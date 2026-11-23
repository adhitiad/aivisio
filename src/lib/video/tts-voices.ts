/**
 * Voice IDs live in the frontend so creators can pick one.
 * They are not secrets and must never be stored in environment variables.
 * API keys stay server-side only.
 */
export const TTS_PROVIDERS = ["custom", "cartesia", "camb", "inworld", "chatterbox"] as const;
export type TtsProvider = (typeof TTS_PROVIDERS)[number];

export type TtsVoiceOption = { id: string; label: string; language: string };

export const TTS_VOICES: Record<TtsProvider, readonly TtsVoiceOption[]> = {
  // "custom" = AI name/id bebas dari /dashboard/providers; voice default alloy.
  custom: [{ id: "alloy", label: "Alloy (default)", language: "id" }],
  cartesia: [
    {
      id: "f3b7c445-d015-40f7-a665-9595e0bc0c90",
      label: "Cartesia · Indonesian Female",
      language: "id",
    },
  ],
  camb: [{ id: "170619", label: "Camb AI · Mars (Indonesia)", language: "id" }],
  inworld: [{ id: "Ashley", label: "Inworld · Ashley", language: "id" }],
  chatterbox: [
    { id: "default", label: "Chatterbox · Bahasa Indonesia (cadangan)", language: "id" },
  ],
};

export function isAllowedTtsVoice(provider: TtsProvider, voiceId: string): boolean {
  return TTS_VOICES[provider].some((voice) => voice.id === voiceId);
}

export function defaultVoiceFor(provider: TtsProvider): string {
  return TTS_VOICES[provider][0]!.id;
}
