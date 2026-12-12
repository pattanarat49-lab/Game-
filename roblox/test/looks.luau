--!nocheck
-- Prints every skill's cast look (shared/skillfx.ts) so test/looks.ts can check the port hands out the same ones.
local T = _G.__TEST
local fx = T.require(T.shared._kids.gen._kids.skillfx)
local game = T.require(T.shared._kids.gen._kids.game)
local ids = game.HERO_IDS
for _, id in ids do
	for slot = 1, 2 do
		local l = fx.skillLook(id, slot)
		print(("%s:%d %s %s %s %.4f %d %d %.2f"):format(id, slot, l.motif, l.tex[1], l.tex[2], l.hue, l.n, l.spin, l.size))
	end
end
print(("shift %d"):format(fx.shiftHue(0x3366ff, 0.3)))
