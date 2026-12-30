/**
 * Contrato RPC do ditado ao vivo (servidor <-> GUI), espelho do fluxo do
 * DSH (`POST /dsh-voz-pt/stream`): abrir sessão, empurrar blocos PCM16 de
 * ~200 ms e receber a hipótese parcial / fim de frase, fechar com o texto
 * final da frase corrente. A definição é duplicada no bundle da GUI
 * (`gui-experimental.cjs`), que não pode importar este arquivo em runtime.
 */
import { Rpc } from '@opencode/plugin/rpc'

const empty = { type: 'object', properties: {}, required: [], additionalProperties: false }

export const VozPt = Rpc.define({
  id: 'voz-pt',
  methods: {
    streamPrepare: {
      input: empty,
      output: {
        type: 'object',
        properties: {
          state: { type: 'string' },
          progressBytes: { type: 'number' },
          totalBytes: { type: 'number' },
          error: { type: 'string' },
        },
        required: ['state', 'progressBytes', 'totalBytes'],
        additionalProperties: false,
      },
    },
    streamStart: {
      input: empty,
      output: {
        type: 'object',
        properties: {
          status: { type: 'string' },
          streamId: { type: 'string' },
          error: { type: 'string' },
        },
        required: ['status'],
        additionalProperties: false,
      },
    },
    streamPush: {
      input: {
        type: 'object',
        properties: {
          streamId: { type: 'string' },
          audioBase64: { type: 'string' },
        },
        required: ['streamId', 'audioBase64'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          endpoint: { type: 'boolean' },
        },
        required: ['text', 'endpoint'],
        additionalProperties: false,
      },
      errors: {
        no_session: {
          type: 'object',
          properties: { streamId: { type: 'string' } },
          required: ['streamId'],
          additionalProperties: false,
        },
      },
    },
    streamStop: {
      input: {
        type: 'object',
        properties: {
          streamId: { type: 'string' },
          audioBase64: { type: 'string' },
        },
        required: ['streamId'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: { text: { type: 'string' } },
        required: ['text'],
        additionalProperties: false,
      },
      errors: {
        no_session: {
          type: 'object',
          properties: { streamId: { type: 'string' } },
          required: ['streamId'],
          additionalProperties: false,
        },
      },
    },
    dictationStart: {
      input: empty,
      output: {
        type: 'object',
        properties: {
          dictationId: { type: 'string' },
          status: { type: 'string' },
          error: { type: 'string' },
        },
        required: ['status'],
        additionalProperties: false,
      },
    },
    dictationStatus: {
      input: {
        type: 'object',
        properties: { dictationId: { type: 'string' } },
        required: ['dictationId'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: {
          state: { type: 'string' },
          committed: { type: 'string' },
          partial: { type: 'string' },
          error: { type: 'string' },
        },
        required: ['state'],
        additionalProperties: false,
      },
    },
    dictationStop: {
      input: {
        type: 'object',
        properties: { dictationId: { type: 'string' } },
        required: ['dictationId'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: { text: { type: 'string' } },
        required: ['text'],
        additionalProperties: false,
      },
    },
    dictationCancel: {
      input: {
        type: 'object',
        properties: { dictationId: { type: 'string' } },
        required: ['dictationId'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: { ok: { type: 'boolean' } },
        required: ['ok'],
        additionalProperties: false,
      },
    },
    transcribePcm: {
      input: {
        type: 'object',
        properties: {
          audioBase64: { type: 'string' },
          sampleRate: { type: 'number' },
        },
        required: ['audioBase64', 'sampleRate'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: { text: { type: 'string' } },
        required: ['text'],
        additionalProperties: false,
      },
    },
    debugLog: {
      input: {
        type: 'object',
        properties: {
          event: { type: 'string' },
          data: { type: 'object', additionalProperties: true },
        },
        required: ['event'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: { ok: { type: 'boolean' } },
        required: ['ok'],
        additionalProperties: false,
      },
    },
  },
  events: {},
})
