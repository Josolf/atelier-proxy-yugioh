export const forceRefocus = (selector = '.radio-train-input-group') => {
    document.querySelector<HTMLElement>(selector)?.focus();
};

export function mergeClass(...args: (boolean | string | undefined | null)[]) {
    return args.filter(Boolean).join(' ');
}

export * from './canvas';
export * from './categorize';
export * from './color';
export * from './condenser';
export * from './font';
export * from './gradient';
export * from './normalize';
export * from './other';
export * from './scale';
