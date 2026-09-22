import type { PackResult, WhoOwnsResult } from './types.js';
export interface FormatContext {
    repo?: string;
    sha?: string;
}
export declare function formatPackMarkdown(result: PackResult, context?: FormatContext): string;
export declare function formatWhoOwnsMarkdown(result: WhoOwnsResult | WhoOwnsResult[], context?: FormatContext): string;
