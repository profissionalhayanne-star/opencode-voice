// Janela (OpenCode 2.7+): pílula "Ditar PT" acima do composer.
// Toque 1: começa a captura do microfone (serviço Audio do host).
// Toque 2: para, manda o PCM16 ao servidor (voz-pt.transcribePcm, Whisper
// local) e insere o texto no composer. Sem streaming de hipóteses parciais:
// a API de captura da 2.7 entrega o áudio somente ao parar.
import plugin from "@opencode/plugin"

// Manual (sem btoa/String.fromCharCode): o ambiente Psychoscript pode não
// ter btoa, e os bytes do host podem não ser um Uint8Array clássico.
function bytesToBase64(bytes) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
  let out = ""
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]
    const hasB = i + 1 < bytes.length
    const hasC = i + 2 < bytes.length
    const b = hasB ? bytes[i + 1] : 0
    const c = hasC ? bytes[i + 2] : 0
    out += alphabet[a >> 2]
    out += alphabet[((a & 3) << 4) | (b >> 4)]
    out += hasB ? alphabet[((b & 15) << 2) | (c >> 6)] : "="
    out += hasC ? alphabet[c & 63] : "="
  }
  return out
}

const defined = plugin.defineWindow((ctx) => {
  console.info("[voz-pt] gui carregada (2.7)")
  const { Audio, Composer, Server, Toast, Console } = ctx.services
  let state = "idle" // idle | recording | busy
  let handle = null
  const changed = ctx.CreateSignal()

  function withTimeout(promise, ms, label) {
    return Promise.race([
      promise,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error(`Travou em: ${label} (timeout de ${Math.round(ms / 1000)}s)`)), ms),
      ),
    ])
  }

  async function toggle() {
    console.info("[voz-pt] toggle", { state })
    if (state === "busy") return
    if (state === "recording") {
      state = "busy"
      changed.Fire()
      try {
        console.info("[voz-pt] parando captura")
        let bytes = handle ? await withTimeout(handle.StopAsync(), 15000, "parar a captura") : null
        handle = null
        if (bytes && !Number.isFinite(bytes.length) && Array.isArray(bytes.data)) bytes = bytes.data
        const byteCount = bytes?.length ?? 0
        console.info("[voz-pt] captura parada", { bytes: byteCount })
        if (!bytes || byteCount === 0) {
          Toast.Error("Nada foi gravado", "A captura voltou vazia. Confira o mute do microfone no Windows (Fn+F4).")
          state = "idle"
          changed.Fire()
          return
        }
        console.info("[voz-pt] enviando ao servidor para transcrever")
        const res = await withTimeout(
          Server.RpcAsync("voz-pt", "transcribePcm", {
            audioBase64: bytesToBase64(bytes),
            sampleRate: 16000,
          }),
          120000,
          "transcrição no servidor",
        )
        const out = res?.json?.data ?? res?.json ?? {}
        const text = String(out.text || "").trim()
        console.info("[voz-pt] transcrito", { chars: text.length })
        if (text) Composer.InsertText(text + " ")
        else Toast.Error("Nada foi entendido", "O áudio foi enviado, mas nenhuma fala foi detectada.")
      } catch (error) {
        console.error("[voz-pt] falha ao transcrever", error)
        Console.Error("falha ao transcrever", String(error?.message ?? error))
        Toast.Error("Falha no ditado", String(error?.message ?? error))
      }
      state = "idle"
      changed.Fire()
      return
    }
    try {
      handle = await Audio.StartCaptureAsync({
        format: "pcm16",
        sampleRate: 16000,
        channels: 1,
        maxSeconds: 600,
      })
      if (!handle) {
        Toast.Error("Microfone indisponível", "Nenhum microfone capturável nesta máquina (confira o mute do Windows).")
        return
      }
      state = "recording"
      changed.Fire()
    } catch (error) {
      Console.Error("falha ao iniciar captura", String(error?.message ?? error))
      Toast.Error("Falha no ditado", String(error?.message ?? error))
    }
  }

  try {
  ctx.AddComposerPill({
    id: "dictate",
    show: () => {
      void changed.Version()
      if (state === "recording") {
        return { label: "● Ouvindo… (toque p/ parar)", tone: "danger", title: "Ditado — toque para parar e transcrever" }
      }
      if (state === "busy") {
        return { label: "Transcrevendo…", title: "Transcrevendo com Whisper local" }
      }
      return { label: "Ditar PT", title: "Ditar em português (grave, toque de novo para inserir o texto)" }
    },
    run: () => {
      void toggle()
    },
  })
  } catch (error) {
    console.error("[voz-pt] AddComposerPill falhou", error)
    Toast.Error("Ditar PT não carregou", String(error?.message ?? error))
  }

  Console.Log("gui carregada (2.7)")
})

// Dupla exportação: ESM (default) e CJS (module.exports), conforme o loader.
if (typeof module !== "undefined" && module.exports !== undefined) {
  module.exports = defined
}
export default defined
