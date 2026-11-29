declare module '@huggingface/transformers' {
  export function pipeline(
    task: 'feature-extraction',
    model: string,
    options?: { device?: 'wasm' | 'webgpu' }
  ): Promise<(
    texts: string | string[],
    options?: { pooling?: 'mean' | 'cls' | 'last_token'; normalize?: boolean }
  ) => Promise<unknown>>
}
