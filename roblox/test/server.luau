--!nocheck
-- Runs the Roblox server script (out/server/main.server.luau) against fake Roblox services:
-- two players join modes, send controls, and we check the snapshots they get back.
local T = _G.__TEST
local S = T.services

local function signal()
	local s = { fns = {} }
	function s:Connect(fn) table.insert(self.fns, fn); return { Disconnect = function() end } end
	function s:Fire(...) for _, fn in self.fns do fn(...) end end
	return s
end

local sent = {}
local remote
_G.__EXTRA.Instance = {
	new = function(class)
		assert(class == "RemoteEvent", "server made a " .. class)
		remote = { Name = "", OnServerEvent = signal() }
		function remote:FireClient(player, kind, data)
			sent[player] = sent[player] or {}
			table.insert(sent[player], { kind = kind, data = data })
		end
		return remote
	end,
}
S.Players = { PlayerRemoving = signal(), PlayerAdded = signal(), GetPlayers = function() return {} end }
S.DataStoreService = { GetDataStore = function() error("no data stores in a test") end }
S.RunService = { Heartbeat = signal(), IsStudio = function() return false end, IsRunning = function() return false end, IsClient = function() return false end }

T.load("out/server/main.server.luau")
assert(remote, "no RemoteEvent")

local function player(id, name)
	local attrs = {}
	return { UserId = id, DisplayName = name, SetAttribute = function(_, k, v) attrs[k] = v end, GetAttribute = function(_, k) return attrs[k] end }
end
local alice = player(1, "Alice")
local bob = player(2, "Bob")
local function lastSnap(p) local l = sent[p]; return l and l[#l] and l[#l].data end
local function tick(seconds) for _ = 1, math.floor(seconds * 60) do S.RunService.Heartbeat:Fire(1 / 60) end end
local function row(snap, id) for _, r in snap.players do if r[1] == id then return r end end end

-- Bot Duel
remote.OnServerEvent:Fire(alice, "join", { mode = "duel", hero = "superman", botHero = "", botLevel = 1 })
tick(4)
local s = lastSnap(alice)
assert(s and s.stage == "duel", "no duel snapshot")
local me = row(s, "u1")
assert(me and me[2] == "superman", "alice not in duel")
print("duel:", s.phase, "#players", #s.players, "bot hero", row(s, "bot") and row(s, "bot")[2])
local x0 = me[3]
for _ = 1, 30 do
	remote.OnServerEvent:Fire(alice, "input", { left = false, right = true, up = false, down = false, aim = 0, shoot = true, dash = false, skill = false, skill2 = false })
	tick(1 / 30)
end
remote.OnServerEvent:Fire(alice, "input", { right = true, skill = true, aim = 0 })
tick(0.3)
s = lastSnap(alice)
me = row(s, "u1")
print("moved right:", x0, "->", me[3], "attackSeq", me[19], "skillSeq", me[20], "bullets", #s.bullets, "zones", #s.zones)
assert(me[3] > x0 + 5 or s.phase ~= "fight", "hero did not move")

-- PvP: Alice and Bob meet
remote.OnServerEvent:Fire(alice, "join", { mode = "pvp", hero = "killua" })
remote.OnServerEvent:Fire(bob, "join", { mode = "pvp", hero = "gojo" })
tick(1)
local sa = lastSnap(alice)
assert(sa.phase == "select", "pvp should wait on the select screen, got " .. sa.phase)
remote.OnServerEvent:Fire(alice, "pick", "gojo")
remote.OnServerEvent:Fire(alice, "ready", true)
remote.OnServerEvent:Fire(bob, "ready", true)
tick(5)
local sb
sa, sb = lastSnap(alice), lastSnap(bob)
assert(row(sa, "u1")[2] == "gojo", "pick did not change the hero")
print("pvp:", sa.phase, "#players", #sa.players, "alice sees", row(sa, "u2") and row(sa, "u2")[2], "bob is", sb.you)
assert(#sa.players >= 2 and sa.stage == "pvp", "pvp did not put both in one room")

-- Solo and room numbers: separate rooms
remote.OnServerEvent:Fire(alice, "join", { mode = "pve", hero = "ace", solo = true })
remote.OnServerEvent:Fire(bob, "join", { mode = "pve", hero = "ace", solo = true })
tick(0.5)
local function humans(snap) local n = 0; for _, r in snap.players do if r[10] == "" and r[1] ~= "bot" then n += 1 end end; return n end
print("solo pve: alice sees", humans(lastSnap(alice)), "player(s), bob", humans(lastSnap(bob)))
assert(humans(lastSnap(alice)) == 1 and humans(lastSnap(bob)) == 1, "solo rooms should hold one player each")
remote.OnServerEvent:Fire(alice, "join", { mode = "pve", hero = "ace", code = "abc" })
remote.OnServerEvent:Fire(bob, "join", { mode = "pve", hero = "ace", code = "ABC" })
tick(0.5)
assert(humans(lastSnap(alice)) == 2, "the same room number should meet")
remote.OnServerEvent:Fire(alice, "prefs", { fav = "gojo", attack = "advance" })
assert(alice:GetAttribute("fav") == "gojo" and alice:GetAttribute("attack") == "advance", "prefs not kept")

-- Classic / Royale fill with bots
remote.OnServerEvent:Fire(bob, "join", { mode = "classic", hero = "ace" })
remote.OnServerEvent:Fire(bob, "ready", true)
tick(6)
local sc = lastSnap(bob)
print("classic:", sc.phase, "#players", #sc.players, "map", sc.map)
remote.OnServerEvent:Fire(bob, "join", { mode = "royale", hero = "ace" })
remote.OnServerEvent:Fire(bob, "ready", true)
tick(6)
local sr = lastSnap(bob)
print("royale:", sr.phase, "#players", #sr.players)
remote.OnServerEvent:Fire(alice, "leave")
S.Players.PlayerRemoving:Fire(bob)
tick(1)
print("server test ok")
