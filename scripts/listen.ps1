Add-Type -AssemblyName System.Speech
$ErrorActionPreference = 'Stop'
try {
  $engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine([System.Globalization.CultureInfo]::new('en-US'))
  $engine.SetInputToDefaultAudioDevice()
  $engine.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
  $engine.InitialSilenceTimeout = [TimeSpan]::FromSeconds(4)
  $engine.BabbleTimeout = [TimeSpan]::FromSeconds(2)
  $engine.EndSilenceTimeout = [TimeSpan]::FromSeconds(1.5)
  $res = $engine.Recognize([TimeSpan]::FromSeconds(10))
  if ($res) { [Console]::Out.WriteLine($res.Text) }
  $engine.Dispose()
} catch { [Console]::Error.WriteLine($_.Exception.Message) }
