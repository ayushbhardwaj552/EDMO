/**
 * Unified TextGenerator interface for EDMO 360 asset generation.
 * Implementations must implement `generateAsset({ assetType, brief, channel })`.
 */
export class TextGenerator {
  constructor(providerName = 'base') {
    if (new.target === TextGenerator) {
      throw new Error('TextGenerator is an abstract base class and cannot be instantiated directly.');
    }
    this.providerName = providerName;
  }

  /**
   * @param {object} params
   * @param {string} params.assetType
   * @param {object} params.brief
   * @param {object} [params.channel]
   * @returns {Promise<{ title: string, content: object, provider: string }>}
   */
  async generateAsset(_params) {
    throw new Error('Subclasses must implement generateAsset().');
  }
}
