/** Shows only the last four characters, matching `App\Support\Presentation\AccountNumberMask`. */
export function maskAccountNumber(number: string): string {
    const trimmed = number.trim();

    return trimmed.length <= 4
        ? '*'.repeat(trimmed.length)
        : '*'.repeat(trimmed.length - 4) + trimmed.slice(-4);
}
