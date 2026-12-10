--!nocheck
-- Every hero plays a short Bot Duel with random inputs (moving, attacking, both
-- skills, dashing). Fails on any Luau runtime error in the ported game code.
local T = _G.__TEST
local TS = T.TS
local G = TS.import(script, T.shared, "gen", "game")
local host = TS.import(script, T.shared, "simHost")
local JS = TS.import(script, T.shared, "js").JS

local seed = 12345
JS.Math.random = function()
	seed = (seed * 16807) % 2147483647
	return seed / 2147483647
end

local stages = { "duel", "pvp", "pve", "lava", "jungle", "dojo", "classic", "royale", "tutorial" }
local onlyStage = _G.__ARGS and _G.__ARGS[2]
_G.__TRACE = _G.__ARGS and _G.__ARGS[3] == "t"
_G.__VERBOSE = _G.__ARGS and _G.__ARGS[3] == "v"
local heroes = G.HERO_IDS
local failures, ran = 0, 0
local t0 = os.clock()
for hi, hero in heroes do
	if _G.__ARGS[4] and hero ~= _G.__ARGS[4] then continue end
	local stage = onlyStage or stages[(hi - 1) % #stages + 1]
	local ok, err = pcall(function()
		local g = host.newSim(stage)
		local sim, state = g.sim, g.state
		sim:addPlayer("p1", "Tester", hero)
		if stage == "pvp" or stage == "pve" then
			sim:pickHero("p1", hero)
			sim:setReady("p1", true)
		end
		if stage == "duel" or stage == "pvp" then sim:addBot(heroes[(hi * 7) % #heroes + 1]) end
		if stage == "pve" then sim:setBot(heroes[(hi * 5) % #heroes + 1]) end
		for step = 1, 30 * 25 do
			local r = JS.Math.random
			sim:setInput("p1", {
				left = r() < 0.3, right = r() < 0.3, up = r() < 0.3, down = r() < 0.3,
				aim = r() * 6.283, shoot = r() < 0.5, dash = r() < 0.05,
				skill = r() < 0.08, skill2 = r() < 0.08, charge2 = r() * 2, reach = r(),
			})
			sim:update(1 / 30)
			if _G.__TRACE then local b = state.players:get("bot"); local q = state.players:get("p1"); print(step, string.format("%.4f", q.x), string.format("%.4f", q.y), string.format("%.4f", q.hp), b and string.format("%.4f %.4f %.4f", b.x, b.y, b.hp) or "-", state.bullets.size, state.zones.size, seed) if step >= tonumber(_G.__ARGS[5] or 1) and step <= tonumber(_G.__ARGS[6] or 107) then state.players:forEach(function(b, id) local br = sim.brains:get(id); print("  P", id, b.hero, string.format("%.3f %.3f %.3f %.2f", b.x, b.y, b.aim, b.hp), br and string.format("%.4f", br.input.aim), br and br.attackTimer and string.format("%.4f", br.attackTimer), br and br.bot and string.format("[%d,\"%.4f\",\"%.4f\",\"%.4f\"]", br.bot.strafe, br.bot.strafeTimer, br.bot.think, br.bot.aimErr) or "0") end) end if step >= 106 and step <= 108 then state.bullets:forEach(function(b, id) print("  B", id, b.kind, string.format("%.3f %.3f %.3f %.3f", b.x, b.y, b.vx, b.vy)) end) end end
		end
		local p = state.players:get("p1")
		if _G.__VERBOSE then local function fmt(v) if type(v) == "number" then if v == math.floor(v) then return string.format("%d", v) end local s = string.format("%.10g", v) return s end return tostring(v) end print(table.concat({hero, stage, "hp", fmt(p.hp), "dealt", fmt(p.dealt), "kos", fmt(p.kos), "falls", fmt(p.falls), "enemies", fmt(state.enemies.size), "phase", state.phase, "wave", fmt(state.wave)}, " ")) end
		return p
	end)
	ran += 1
	if _G.__TRACE then break end
	if not ok then
		failures += 1
		print(("FAIL %-14s %-8s %s"):format(hero, stage, tostring(err)))
	end
end
print(("%d heroes, %d failed, %.1fs"):format(ran, failures, os.clock() - t0))
