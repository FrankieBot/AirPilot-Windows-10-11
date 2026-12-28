// Corre dentro del hilo de sonido de la ventana de Live (AudioWorklet), solo cuando la escucha de corrido está
// encendida. Junta el sonido del micrófono en bloques de 20 ms (320 muestras a 16 kHz), los pasa a enteros de
// 16 bits y se los entrega a la página. No guarda ni envía nada por su cuenta.
/* global AudioWorkletProcessor, registerProcessor */
class AirPilotBlocks extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Int16Array(320);
    this.filled = 0;
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    for (let i = 0; i < channel.length; i += 1) {
      const sample = Math.max(-1, Math.min(1, channel[i]));
      this.block[this.filled] = sample < 0 ? sample * 32768 : sample * 32767;
      this.filled += 1;
      if (this.filled === this.block.length) {
        const out = this.block.buffer.slice(0);
        this.port.postMessage(out, [out]);
        this.filled = 0;
      }
    }
    return true;
  }
}
registerProcessor('airpilot-blocks', AirPilotBlocks);
