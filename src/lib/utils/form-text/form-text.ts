/** Read a text field from FormData, trimmed. File entries and missing fields yield `''`. */
export function formText(data: FormData, name: string): string {
	const value = data.get(name);
	return typeof value === 'string' ? value.trim() : '';
}
