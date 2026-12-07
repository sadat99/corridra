// Which programme the room shows. A programme just made or linked is not in the list until it has loaded: nothing is chosen
// meanwhile (the page says it is loading), so the first, older programme is never shown in its place.
export type ChoiceInput = {
  chosenId: string | null;
  allIds: readonly string[];
  visibleIds: readonly string[];
  status: 'loading' | 'ready' | 'failed' | 'denied' | 'unavailable';
  hasMorePages: boolean;
  justPublished: string | null;
};
export function isChosenLoading(input: ChoiceInput): boolean {
  const { chosenId } = input;
  return (
    chosenId !== null &&
    !input.allIds.includes(chosenId) &&
    (input.status === 'loading' || input.hasMorePages || input.justPublished === chosenId)
  );
}
export function chooseProgramme(input: ChoiceInput): string | undefined {
  if (isChosenLoading(input)) return undefined;
  return input.visibleIds.find((id) => id === input.chosenId) ?? input.visibleIds[0];
}
