/** 4px grid. */
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export type Spacing = keyof typeof spacing;

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, full: 9999 } as const;
export type Radius = keyof typeof radius;

/** Minimum touch target (iOS HIG 44, Material 48). */
export const MIN_TARGET = 44;
