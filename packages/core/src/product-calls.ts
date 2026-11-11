/**
 * Which calls an agent records (D-77): what the product does, not the technology that builds it. The decisions alone
 * must be enough to build the app again with another technology.
 */
export const PRODUCT_CALLS =
  'Record only a product call: a call about what the product does for the people and agents who use it. ' +
  'Write it in product words, with no technology names. The test: the decision is still true when the app is built again with another technology. ' +
  'For a technical call that changes the product, record the product effect. Do not record any other technical call: write it in the proof.';
