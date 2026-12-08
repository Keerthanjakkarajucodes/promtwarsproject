import '@testing-library/jest-dom/vitest';

// jsdom does not implement layout APIs used for focus/scroll management.
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
