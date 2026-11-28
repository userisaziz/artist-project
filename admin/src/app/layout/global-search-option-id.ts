/** The DOM id of a search hit, so the box can point aria-activedescendant at it and Enter can open it. */
export const optionId = (listId: string, index: number) => `${listId}-opt-${index}`
