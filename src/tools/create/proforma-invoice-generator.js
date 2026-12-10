// Proforma Invoice Generator: the Invoice Generator editor preset to this document type.
import { mountDoc } from './invoice-generator.js';

export async function mount(root, tool) {
  return mountDoc(root, tool, 'proforma');
}
