--!nocheck
local T = _G.__TEST
local TS = T.TS
local gameMod = TS.import(script, T.shared, "gen", "game")
local simMod = TS.import(script, T.shared, "gen", "sim")
print("heroes:", #gameMod.HERO_IDS)
