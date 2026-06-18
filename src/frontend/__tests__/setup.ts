import '@testing-library/jest-dom'

// Polyfill WebSocket for jsdom test environment
const { WebSocket } = await import('ws')
globalThis.WebSocket = WebSocket as unknown as typeof globalThis.WebSocket

// Polyfill scrollTo for jsdom
Element.prototype.scrollTo = function () {}
