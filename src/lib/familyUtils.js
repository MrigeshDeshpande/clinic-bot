/**
 * Shared helpers for family relationship management.
 */

export const VALID_RELATIONSHIP_TYPES = ['spouse', 'child', 'parent', 'sibling', 'guardian', 'other'];

export const RELATIONSHIP_LABELS = {
  spouse: 'Spouse',
  child: 'Child',
  parent: 'Parent',
  sibling: 'Sibling',
  guardian: 'Guardian',
  other: 'Other',
};

const INVERSE_MAP = {
  child: 'parent',
  parent: 'child',
  guardian: 'child',
  spouse: 'spouse',
  sibling: 'sibling',
  other: 'other',
};

/**
 * Returns the inverse relationship type when linking A -> B.
 * e.g. if B is A's "child", then A is B's "parent".
 */
export function getInverseRelationship(type) {
  return INVERSE_MAP[type] || 'other';
}

export function normalizeRelationshipType(type) {
  return VALID_RELATIONSHIP_TYPES.includes(type) ? type : 'other';
}
