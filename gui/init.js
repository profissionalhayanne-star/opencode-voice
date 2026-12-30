// Janela (OpenCode 2.7+): pílula "Ditar PT" acima do composer — ditado AO VIVO.
// Toque 1: o servidor abre a captura do microfone (processo Python) e alimenta
// o reconhecedor streaming Zipformer conforme você fala; este painel consulta
// o status a cada ~500 ms e escreve committed+partial no composer na hora.
// Toque 2: para, busca o texto final e fecha.
// (A captura do host Audio.StartCaptureAsync só entrega o áudio ao parar —
// por isso a captura ao vivo roda no servidor, com o modelo já pré-carregado.)
import plugin from "@opencode/plugin"

function joinText(left, right) {
  const a = String(left || "").trim()
  const b = String(right || "").trim()
  if (!a) return b
  if (!b) return a
  return a + " " + b
}

const defined = plugin.defineWindow((ctx) => {
  console.info("[voz-pt] gui carregada (2.7, ao vivo no servidor)")
  const { Composer, Server, Toast, Console } = ctx.services
  let state = "idle" // idle | loading | recording | busy
  let dictationId = null
  let baseText = ""
  let lastWritten = ""
  let mode = "replace" // replace | insert
  let baselineCommitted = ""
  let insertedUpTo = 0
  let partialNow = ""
  let generation = 0
  const changed = ctx.CreateSignal()

  async function rpc(method, input) {
    const res = await Server.RpcAsync("voz-pt", method, input || {})
    if (res && res.ok === false) {
      throw new Error(res.error || res.text || "Falha na chamada ao servidor de voz.")
    }
    // O formato exato varia (resposta direta, {data}, JSON em texto): desembrulha tudo.
    let out = res?.json ?? res?.data ?? res ?? {}
    if (typeof out === "string") {
      try {
        out = JSON.parse(out)
      } catch {
        out = {}
      }
    }
    if (out && typeof out === "object" && "data" in out && out.data && typeof out.data === "object") {
      return out.data
    }
    return out && typeof out === "object" ? out : {}
  }

  function applyLive(committed, partial) {
    const inner = [committed, partial].map((s) => String(s || "").trim()).filter(Boolean).join(" ")
    if (mode === "replace") {
      if (Composer.Text() !== lastWritten) {
        // Usuário editou durante o ditado: não sobrescrever — daqui em
        // diante só insere as frases novas concluídas.
        mode = "insert"
        baselineCommitted = committed
        insertedUpTo = committed.length
      } else {
        const desired = joinText(baseText, inner)
        if (desired !== lastWritten) {
          Composer.SetText(desired)
          lastWritten = desired
        }
        return
      }
    }
    if (mode === "insert") {
      const expected = baselineCommitted
      const delta = committed.startsWith(expected) ? committed.slice(expected.length) : ""
      const fresh = delta.slice(insertedUpTo - expected.length)
      if (fresh.trim()) {
        Composer.InsertText((delta.startsWith(" ") || insertedUpTo === expected.length ? "" : " ") + fresh.trim() + " ")
        insertedUpTo = expected.length + delta.length
      }
    }
  }

  async function startLive(gen) {
    const startedAt = Date.now()
    for (;;) {
      if (gen !== generation) return false
      const started = await rpc("dictationStart", {})
      console.info("[voz-pt] dictationStart ->", started)
      if (started.dictationId) {
        dictationId = started.dictationId
        return true
      }
      if (started.status === "error") throw new Error(started.error || "Falha ao iniciar o ditado.")
      if (started.status === "disabled") throw new Error(started.error || "Ditado desativado.")
      if (Date.now() - startedAt > 120000) throw new Error("O modelo de ditado demorou demais para ficar pronto.")
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
  }

  async function stopLive() {
    const id = dictationId
    dictationId = null
    if (!id) return ""
    try {
      const out = await rpc("dictationStop", { dictationId: id })
      return String(out.text || "")
    } catch {
      return ""
    }
  }

  async function toggle() {
    console.info("[voz-pt] toggle", { state })
    if (state === "busy") return
    if (state === "loading" || state === "recording") {
      generation += 1
      const finalText = await stopLive()
      if (finalText) {
        if (mode === "replace") {
          if (Composer.Text() === lastWritten) Composer.SetText(joinText(baseText, finalText))
          else Composer.InsertText(finalText + " ")
        } else {
          const suffix = finalText.startsWith(baselineCommitted) ? finalText.slice(insertedUpTo) : finalText
          if (suffix.trim()) Composer.InsertText(suffix.trim() + " ")
        }
      }
      state = "idle"
      partialNow = ""
      changed.Fire()
      return
    }
    const gen = ++generation
    state = "loading"
    changed.Fire()
    try {
      baseText = Composer.Text()
      lastWritten = baseText
      mode = "replace"
      baselineCommitted = ""
      insertedUpTo = 0
      const ok = await startLive(gen)
      if (!ok || gen !== generation) return
      state = "recording"
      changed.Fire()
      console.info("[voz-pt] gravando ao vivo no servidor")
      for (;;) {
        if (gen !== generation) return
        const status = await rpc("dictationStatus", { dictationId })
        if (status.state === "error") throw new Error(status.error || "Falha na captura do microfone.")
        const committed = String(status.committed || "")
        const partial = String(status.partial || "")
        if (committed !== baselineCommitted || partial !== partialNow) {
          applyLive(committed, partial)
          if (partial !== partialNow) changed.Fire()
          partialNow = partial
        }
        if (status.state === "done") {
          const finalText = await stopLive()
          if (gen !== generation) return
          if (finalText && mode === "replace" && Composer.Text() === lastWritten) {
            Composer.SetText(joinText(baseText, finalText))
          }
          break
        }
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      state = "idle"
      partialNow = ""
    } catch (error) {
      if (gen !== generation) return
      console.error("[voz-pt] falha no ditado", error)
      Toast.Error("Falha no ditado", String(error?.message ?? error))
      state = "idle"
      partialNow = ""
    }
    changed.Fire()
  }

  try {
    ctx.AddComposerPill({
      id: "dictate",
      show: () => {
        void changed.Version()
        if (state === "recording") {
          return {
            label: partialNow ? `● ${partialNow.slice(-48)}` : "● Ouvindo… (toque p/ parar)",
            tone: "danger",
            title: "Ditado ao vivo — toque para parar",
          }
        }
        if (state === "loading") {
          return { label: "Preparando…", title: "Preparando o microfone/modelo" }
        }
        if (state === "busy") {
          return { label: "Transcrevendo…", title: "Transcrevendo com Whisper local" }
        }
        return { label: "Ditar PT", title: "Ditar em português ao vivo (texto no rascunho, sem enviar)" }
      },
      run: () => {
        void toggle()
      },
    })
  } catch (error) {
    console.error("[voz-pt] AddComposerPill falhou", error)
    Toast.Error("Ditar PT não carregou", String(error?.message ?? error))
  }

  Console.Log("gui carregada (2.7, ao vivo)")
})

// Dupla exportação: ESM (default) e CJS (module.exports), conforme o loader.
if (typeof module !== "undefined" && module.exports !== undefined) {
  module.exports = defined
}
export default defined
