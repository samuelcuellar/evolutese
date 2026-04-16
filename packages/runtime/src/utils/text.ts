export function humanize(text: string): string {
    if (!text) return text;
    return text
        .split(/[._-]/)
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}
