// The app map as data: the view model, the layout and the geometry. Pure functions with no React, so a server can
// run them. This entry has no 'use client' banner (see vite.config.ts): the Map page lays out a repo's map on the
// server with layoutAppMap, and Next.js would turn any export of a client module into a reference it cannot call.
export * from './components/AppMap/geometry.js';
export * from './components/AppMap/model.js';
export * from './components/AppMap/layout.js';
