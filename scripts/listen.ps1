# AirPilot Live dictation: one phrase per run, answered as one ASCII JSON line.
# -Check reports the default microphone and the installed recognizers without opening the microphone.
# Keep this file ASCII: Windows PowerShell 5.1 misreads other characters in a script without a BOM.
param(
  [string]$Language = 'auto',
  [switch]$Check,
  [int]$Seconds = 10
)

$ErrorActionPreference = 'Stop'

function Write-Result($data) {
  $json = ConvertTo-Json -InputObject $data -Compress -Depth 4
  $text = New-Object System.Text.StringBuilder
  foreach ($char in $json.ToCharArray()) {
    $code = [int]$char
    if ($code -lt 32 -or $code -gt 126) { [void]$text.AppendFormat('\u{0:x4}', $code) } else { [void]$text.Append($char) }
  }
  [Console]::Out.WriteLine($text.ToString())
}

$helper = @'
using System;
using System.Runtime.InteropServices;
using System.Speech.Recognition;

namespace AirPilotAudio
{
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    internal class DeviceEnumerator { }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMMDeviceEnumerator
    {
        [PreserveSig] int EnumAudioEndpoints(int dataFlow, int stateMask, out IntPtr devices);
        [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMMDevice
    {
        [PreserveSig] int Activate(ref Guid iid, int context, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object instance);
        [PreserveSig] int OpenPropertyStore(int access, out IPropertyStore store);
    }

    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IPropertyStore
    {
        [PreserveSig] int GetCount(out int count);
        [PreserveSig] int GetAt(int index, out PropertyKey key);
        [PreserveSig] int GetValue(ref PropertyKey key, out PropVariant value);
    }

    // Only the two readers are called; the other entries keep the COM method order.
    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IAudioEndpointVolume
    {
        [PreserveSig] int Slot1();
        [PreserveSig] int Slot2();
        [PreserveSig] int Slot3();
        [PreserveSig] int Slot4();
        [PreserveSig] int Slot5();
        [PreserveSig] int Slot6();
        [PreserveSig] int GetMasterVolumeLevelScalar(out float level);
        [PreserveSig] int Slot8();
        [PreserveSig] int Slot9();
        [PreserveSig] int Slot10();
        [PreserveSig] int Slot11();
        [PreserveSig] int Slot12();
        [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool muted);
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct PropertyKey
    {
        public Guid Format;
        public int Id;
    }

    [StructLayout(LayoutKind.Explicit, Size = 24)]
    internal struct PropVariant
    {
        [FieldOffset(0)] public ushort Kind;
        [FieldOffset(8)] public IntPtr Pointer;
    }

    public class EndpointInfo
    {
        public bool Found;
        public string Name = "";
        public bool Muted;
        public int Volume = -1;
    }

    public static class Endpoint
    {
        // Reads the default recording device. It opens no audio stream.
        public static EndpointInfo Read()
        {
            EndpointInfo info = new EndpointInfo();
            IMMDeviceEnumerator devices = (IMMDeviceEnumerator)(object)new DeviceEnumerator();
            IMMDevice device;
            if (devices.GetDefaultAudioEndpoint(1, 0, out device) != 0 || device == null) return info;
            info.Found = true;

            IPropertyStore store;
            if (device.OpenPropertyStore(0, out store) == 0 && store != null)
            {
                PropertyKey key = new PropertyKey();
                key.Format = new Guid("A45C254E-DF1C-4EFD-8020-67D146A850E0");
                key.Id = 14;
                PropVariant value;
                if (store.GetValue(ref key, out value) == 0 && value.Kind == 31 && value.Pointer != IntPtr.Zero)
                    info.Name = Marshal.PtrToStringUni(value.Pointer);
            }

            Guid iid = typeof(IAudioEndpointVolume).GUID;
            object instance;
            if (device.Activate(ref iid, 23, IntPtr.Zero, out instance) == 0 && instance != null)
            {
                IAudioEndpointVolume volume = (IAudioEndpointVolume)instance;
                bool muted;
                float level;
                if (volume.GetMute(out muted) == 0) info.Muted = muted;
                if (volume.GetMasterVolumeLevelScalar(out level) == 0) info.Volume = (int)Math.Round(level * 100);
            }
            return info;
        }
    }

    public static class Meter
    {
        public static int Events;
        public static int Peak;

        public static void Watch(SpeechRecognitionEngine engine)
        {
            engine.AudioLevelUpdated += delegate(object sender, AudioLevelUpdatedEventArgs e)
            {
                Events++;
                if (e.AudioLevel > Peak) Peak = e.AudioLevel;
            };
        }
    }
}
'@

function Select-Recognizer($installed, $wanted) {
  $orders = @{ es = @('es-PR', 'es-US', 'es-MX', 'es-ES'); en = @('en-US', 'en-GB', 'en-CA') }
  foreach ($prefix in $wanted) {
    foreach ($name in $orders[$prefix]) {
      $match = $installed | Where-Object { $_.Culture.Name -eq $name } | Select-Object -First 1
      if ($match) { return $match }
    }
    $match = $installed | Where-Object { $_.Culture.Name -like ($prefix + '-*') -or $_.Culture.Name -eq $prefix } | Select-Object -First 1
    if ($match) { return $match }
  }
  return $null
}

try {
  if (@('auto', 'es', 'en') -notcontains $Language) { $Language = 'auto' }
  if ($Seconds -lt 3) { $Seconds = 3 }
  if ($Seconds -gt 20) { $Seconds = 20 }

  Add-Type -AssemblyName System.Speech
  $speech = [System.Speech.Recognition.SpeechRecognitionEngine].Assembly.Location

  # Without the helper the dictation still runs; it only loses the muted-microphone warning.
  $endpoint = $null
  $metered = $false
  $helperError = $null
  try {
    Add-Type -TypeDefinition $helper -ReferencedAssemblies $speech -IgnoreWarnings
    $endpoint = [AirPilotAudio.Endpoint]::Read()
    $metered = $true
  } catch { $endpoint = $null; $helperError = $_.Exception.Message }

  $installed = @([System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers())
  $names = @($installed | ForEach-Object { $_.Culture.Name })
  $wanted = if ($Language -eq 'auto') { @('es', 'en') } else { @($Language) }
  $recognizer = Select-Recognizer $installed $wanted
  if (-not $recognizer -and $Language -eq 'auto' -and $installed.Count -gt 0) { $recognizer = $installed[0] }
  $culture = if ($recognizer) { $recognizer.Culture.Name } else { $null }

  if ($Check) {
    Write-Result @{
      ok = $true; check = $true
      found = if ($endpoint) { [bool]$endpoint.Found } else { $null }
      device = if ($endpoint -and $endpoint.Found) { $endpoint.Name } else { $null }
      muted = [bool]($endpoint -and $endpoint.Found -and $endpoint.Muted)
      volume = if ($endpoint -and $endpoint.Found) { $endpoint.Volume } else { -1 }
      recognizers = $names
      language = $culture
      helper = $helperError
    }
    exit 0
  }

  if ($endpoint -and -not $endpoint.Found) { Write-Result @{ ok = $false; code = 'no_device' }; exit 0 }
  if ($endpoint -and $endpoint.Muted) { Write-Result @{ ok = $false; code = 'muted'; device = $endpoint.Name }; exit 0 }
  if (-not $recognizer) { Write-Result @{ ok = $false; code = 'no_recognizer'; wanted = $Language; installed = $names }; exit 0 }

  $engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine($recognizer)
  try {
    $engine.SetInputToDefaultAudioDevice()
    $engine.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
    $engine.InitialSilenceTimeout = [TimeSpan]::FromSeconds(4)
    $engine.BabbleTimeout = [TimeSpan]::FromSeconds(2)
    $engine.EndSilenceTimeout = [TimeSpan]::FromSeconds(1.5)
    if ($metered) { [AirPilotAudio.Meter]::Watch($engine) }
    $heard = $engine.Recognize([TimeSpan]::FromSeconds($Seconds))
    if ($heard -and $heard.Text) {
      Write-Result @{ ok = $true; text = $heard.Text; confidence = [double]$heard.Confidence; language = $culture }
    } elseif ($metered -and [AirPilotAudio.Meter]::Events -gt 0 -and [AirPilotAudio.Meter]::Peak -eq 0) {
      Write-Result @{ ok = $false; code = 'no_signal'; language = $culture }
    } else {
      Write-Result @{ ok = $false; code = 'no_speech'; language = $culture }
    }
  } finally { $engine.Dispose() }
} catch {
  Write-Result @{ ok = $false; code = 'error'; detail = $_.Exception.Message }
}
