// Pictures uploaded to Roblox for the menus (the same files as the web game's client/public,
// plus out/ui-atlas.png from tools/render-ui.mjs). Empty = not uploaded yet: the menus then
// fall back to plain colours and Frame-drawn portraits.
export const ASSETS = {
	/** client/public/home-sky.jpg (1850 x 850): the home screen's sky island. */
	homeSky: "rbxassetid://71859674249538",
	/** client/public/frame-dark.png (96 x 96, 9-sliced at 18 px): the bronze frame with gold corner stars. */
	frameDark: "rbxassetid://106940146976995",
	/** client/public/frame-light.png: the same frame, light (the SPIN button). */
	frameLight: "rbxassetid://80113730673201",
	/** out/ui-atlas.png: hero portraits and Classic map thumbnails (see shared/uiatlas.ts). */
	atlas: "rbxassetid://90623763932333",
};
