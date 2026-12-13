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
local now = 1000000
_G.__EXTRA.os = setmetatable({ time = function() return now end }, { __index = os })
S.TeleportService = { TeleportInitFailed = signal(), TeleportAsync = function() error("no teleports in a test") end }
S.MemoryStoreService = { GetSortedMap = function() error("no memory stores in a test (not published)") end }
S.HttpService = { GenerateGUID = function() return "guid" end }
local prompted = {}
S.MarketplaceService = { PromptProductPurchase = function(_, p, id) table.insert(prompted, { p = p, id = id }) end, PromptProductPurchaseFinished = signal() }
S.PolicyService = { GetPolicyInfoForPlayerAsync = function(_, p) return { ArePaidRandomItemsRestricted = p.Name == "Rex" } end }
_G.__EXTRA.Enum = _G.__EXTRA.Enum or { ProductPurchaseDecision = { NotProcessedYet = "NotProcessedYet", PurchaseGranted = "PurchaseGranted" } }
local Enum = _G.__EXTRA.Enum
local byId = {}
S.Players.GetPlayerByUserId = function(_, id) return byId[id] end
-- A product id for the SUPER SPIN (the real one is set in shared/market.ts once made).
T.require(T.shared.market).SUPER_SPIN_PRODUCT = 777
S.RunService = { Heartbeat = signal(), IsStudio = function() return false end, IsRunning = function() return false end, IsClient = function() return false end }

S.ServerScriptService = T.node("ServerScriptService", nil, nil, "Folder")
do
	local f = T.node("Riftborn", T.ROOT .. "out/server", S.ServerScriptService, "Folder")
	S.ServerScriptService._kids.Riftborn = f
	T.scan(f, T.ROOT .. "out/server")
end
T.load("out/server/main.server.luau")
assert(remote, "no RemoteEvent")

local function player(id, name)
	local attrs = {}
	return { UserId = id, Name = name, DisplayName = name, SetAttribute = function(_, k, v) attrs[k] = v end, GetAttribute = function(_, k) return attrs[k] end }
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
-- Matchmaking (one server, as in Studio): Classic 1v1 puts both in one room, one hero a side, no bots
local function lastNote(p) local l = sent[p] or {}; for i = #l, 1, -1 do if l[i].kind == "mm" then return l[i].data end end end
local carol = player(3, "Carol")
remote.OnServerEvent:Fire(alice, "queue", "c1")
assert(lastNote(alice).state == "searching", "no searching note")
T.wake()
assert(lastNote(alice).state == "searching" and lastNote(alice).waiting == 1, "1v1 started with one player (or no count)")
remote.OnServerEvent:Fire(carol, "queue", "c3")
remote.OnServerEvent:Fire(bob, "queue", "c1")
T.wake()
local na, nb = lastNote(alice), lastNote(bob)
assert(na.state == "start" and nb.state == "start" and na.key == nb.key and na.queue == "c1", "1v1 match not made")
assert(lastNote(carol).state == "searching", "carol (3v3) should still wait")
remote.OnServerEvent:Fire(carol, "join", { mode = "classic", hero = "ace", match = na.key })
tick(0.2)
assert(lastSnap(carol).stage ~= "classic" or lastSnap(carol).match ~= "c1", "a stranger got into the 1v1")
remote.OnServerEvent:Fire(alice, "join", { mode = "classic", hero = "gojo", match = na.key })
tick(0.2)
assert(lastSnap(alice).arriving == 1, "should wait for bob to arrive")
remote.OnServerEvent:Fire(alice, "ready", true)
tick(1)
assert(lastSnap(alice).phase == "select", "1v1 started before bob arrived")
remote.OnServerEvent:Fire(bob, "join", { mode = "classic", hero = "ace", match = nb.key })
remote.OnServerEvent:Fire(bob, "team", 1)
remote.OnServerEvent:Fire(bob, "ready", true)
tick(6)
sa = lastSnap(alice)
local ra, rb = row(sa, "u1"), row(sa, "u2")
print("1v1 match:", sa.phase, "#players", #sa.players, "teams", ra[11], rb[11], "match", sa.match)
assert(sa.stage == "classic" and sa.map == 6 and sa.match == "c1" and humans(sa) == 2, "1v1 should be two heroes on the Classic 1v1 map (Duel Ranch)")
local ya, yb = ra[4], rb[4]
print("1v1 spawns y:", ya, yb)
assert(sa.phase ~= "select", "1v1 did not start")

-- Classic 3v3: alone in Studio it starts after 30 s with bots; cancel works
remote.OnServerEvent:Fire(carol, "unqueue")
assert(lastNote(carol).state == "idle", "cancel not confirmed")
remote.OnServerEvent:Fire(carol, "queue", "c3")
now += 10; T.wake()
assert(lastNote(carol).state == "searching", "3v3 started too early")
now += 25; T.wake()
local nc = lastNote(carol)
assert(nc.state == "start" and nc.queue == "c3", "3v3 did not start after the wait")
remote.OnServerEvent:Fire(carol, "join", { mode = "classic", hero = "ace", match = nc.key })
remote.OnServerEvent:Fire(carol, "ready", true)
tick(6)
local s3 = lastSnap(carol)
print("3v3 match:", s3.phase, "#players", #s3.players)
assert(#s3.players == 6, "3v3 should fill to 6 with bots")
-- Open World: walk to the cave portal, press READY, and land in an Ancient Ruins room
remote.OnServerEvent:Fire(alice, "join", { mode = "world", hero = "superman" })
tick(1)
local sw = lastSnap(alice)
assert(sw.stage == "world", "no world snapshot")
-- (the way from the spawn, found once with a grid search on the shared map)
for _, wp in { { 1039.5, 787.5 }, { 1039.5, 577.5 }, { 1060.5, 577.5 }, { 1060.5, 264.6 } } do
	for _ = 1, 400 do
		local r = row(lastSnap(alice), "u1")
		local dx, dy = wp[1] - r[3], wp[2] - r[4]
		if math.abs(dx) < 4 and math.abs(dy) < 4 then break end
		remote.OnServerEvent:Fire(alice, "input", { right = dx > 2, left = dx < -2, down = dy > 2, up = dy < -2, aim = 0 })
		tick(1 / 30)
	end
end
local r = row(lastSnap(alice), "u1")
print("world: walked to", math.floor(r[3]), math.floor(r[4]))
remote.OnServerEvent:Fire(alice, "ready", true)
tick(5)
local gotGoto = false
for _, m in sent[alice] do if m.kind == "goto" and m.data.stage == "dungeon" then gotGoto = true end end
local sd = lastSnap(alice)
print("portal: goto dungeon", gotGoto, "now in", sd.stage)
assert(gotGoto and sd.stage == "dungeon", "portal did not take alice to the dungeon")
remote.OnServerEvent:Fire(alice, "leave")
S.Players.PlayerRemoving:Fire(bob)
tick(1)
-- Hero unlocks: a new player picks 3 of 10 starters, may only play those, wins earn spins, a spin unlocks one more.
local carol = player(3, "Carol")
S.Players.PlayerAdded:Fire(carol)
tick(0.1)
assert(carol:GetAttribute("unlocks") == true, "unlocks not loaded")
assert(carol:GetAttribute("owned") == "", "a new player should own nothing yet")
local offer = string.split(carol:GetAttribute("offer"), ",")
assert(#offer == 10, "10 starters should be offered, got " .. #offer)
remote.OnServerEvent:Fire(carol, "starters", { offer[1], offer[2], "notahero" })
assert(carol:GetAttribute("owned") == "", "a bad starter pick was taken")
remote.OnServerEvent:Fire(carol, "starters", { offer[1], offer[2], offer[3] })
local owned = string.split(carol:GetAttribute("owned"), ",")
assert(#owned == 3 and carol:GetAttribute("offer") == "", "starters not taken")
remote.OnServerEvent:Fire(carol, "spin")
local last = sent[carol][#sent[carol]]
assert(last.kind == "spun" and last.data.error, "a spin with no spins should fail")
-- A locked hero can't be played: joining with one gives the first owned hero.
remote.OnServerEvent:Fire(carol, "join", { mode = "duel", hero = offer[5], botLevel = 0 })
tick(1)
assert(row(lastSnap(carol), "u3")[2] == offer[1], "played a locked hero")
-- Studio test runs get spins to try: a spin unlocks a hero not owned yet.
S.RunService.IsStudio = function() return true end
local dave = player(4, "Dave")
S.Players.PlayerAdded:Fire(dave)
tick(0.1)
local doffer = string.split(dave:GetAttribute("offer"), ",")
remote.OnServerEvent:Fire(dave, "starters", { doffer[1], doffer[2], doffer[3] })
local spins0 = dave:GetAttribute("spins")
remote.OnServerEvent:Fire(dave, "spin")
local got = sent[dave][#sent[dave]].data.hero
assert(got and not T.require(T.shared.market).isBlue(got), "spin gave nothing or a blue-star hero")
assert(dave:GetAttribute("spins") == spins0 - 1, "spin not spent")
assert(table.find(string.split(dave:GetAttribute("owned"), ","), got), "spun hero not owned")
-- Spins may land on owned heroes (duplicates allowed): the owned list never repeats one.
local seen = {}
for _, h in string.split(dave:GetAttribute("owned"), ",") do assert(not seen[h], "owned twice: " .. h); seen[h] = true end
-- MARKET: buy a chosen locked hero with spins (price by stars); owned or too dear is refused.
local ownedNow = string.split(dave:GetAttribute("owned"), ",")
remote.OnServerEvent:Fire(dave, "buy", ownedNow[1])
assert(sent[dave][#sent[dave]].kind == "bought" and sent[dave][#sent[dave]].data.error, "bought a hero already owned")
local want
for _, h in doffer do if not table.find(string.split(dave:GetAttribute("owned"), ","), h) and T.require(T.shared.market).priceOf(h) <= dave:GetAttribute("spins") then want = h break end end
local spins1 = dave:GetAttribute("spins")
remote.OnServerEvent:Fire(dave, "buy", want)
local b = sent[dave][#sent[dave]]
assert(b.kind == "bought" and b.data.hero == want, "market buy failed: " .. tostring(b.data.error))
assert(dave:GetAttribute("spins") < spins1, "market buy cost nothing")
assert(table.find(string.split(dave:GetAttribute("owned"), ","), want), "bought hero not owned")
remote.OnServerEvent:Fire(carol, "buy", offer[6])
assert(sent[carol][#sent[carol]].data.error, "carol bought with no spins")
-- SUPER SPIN: 10 spins for a 5-star or blue-star hero; blue-star heroes never in the starter offer.
local market = T.require(T.shared.market)
local erin = player(6, "Erin")
byId[6] = erin
S.Players.PlayerAdded:Fire(erin)
tick(0.1)
local eoffer = string.split(erin:GetAttribute("offer"), ",")
for _, h in eoffer do assert(not market.isBlue(h), "blue-star hero offered as a starter: " .. h) end
remote.OnServerEvent:Fire(erin, "starters", { eoffer[1], eoffer[2], eoffer[3] })
remote.OnServerEvent:Fire(erin, "buy", "saitama")
assert(sent[erin][#sent[erin]].data.error, "bought a blue-star hero")
remote.OnServerEvent:Fire(erin, "superspin")
assert(#prompted == 1 and prompted[1].p == erin and prompted[1].id == 777, "super spin did not prompt the purchase")
local R = S.MarketplaceService.ProcessReceipt
assert(R({ ProductId = 1, PlayerId = 6, PurchaseId = "x" }) == Enum.ProductPurchaseDecision.NotProcessedYet, "granted an unknown product")
local n0 = #string.split(erin:GetAttribute("owned"), ",")
assert(R({ ProductId = 777, PlayerId = 6, PurchaseId = "p1" }) == Enum.ProductPurchaseDecision.PurchaseGranted, "receipt not granted")
local sp = sent[erin][#sent[erin]]
assert(sp.kind == "spun" and sp.data.hero, "super spin failed: " .. tostring(sp.data.error))
assert(market.tierOf(sp.data.hero) >= 5, "super spin gave less than 5 stars: " .. sp.data.hero)
assert(table.find(string.split(erin:GetAttribute("owned"), ","), sp.data.hero), "super spin hero not owned")
-- The same receipt again gives nothing more.
assert(R({ ProductId = 777, PlayerId = 6, PurchaseId = "p1" }) == Enum.ProductPurchaseDecision.PurchaseGranted, "repeat receipt refused")
local n1 = #string.split(erin:GetAttribute("owned"), ",")
assert(sent[erin][#sent[erin]] == sp, "repeat receipt granted twice")
-- Blue odds ~10%: many receipts on a fresh copy of the pools.
local blue = 0
for i = 1, 400 do
	R({ ProductId = 777, PlayerId = 6, PurchaseId = "q" .. i })
	local h = sent[erin][#sent[erin]].data.hero
	assert(h and market.tierOf(h) >= 5, "super spin gave nothing or less than 5 stars")
	if market.isBlue(h) then blue += 1 end
end
assert(blue >= 20 and blue <= 70, "blue-star odds far from 10%: " .. blue .. "/400")
-- Restricted players are never prompted.
local rex = player(7, "Rex")
S.Players.PlayerAdded:Fire(rex)
tick(0.1)
local roffer = string.split(rex:GetAttribute("offer"), ",")
remote.OnServerEvent:Fire(rex, "starters", { roffer[1], roffer[2], roffer[3] })
remote.OnServerEvent:Fire(rex, "superspin")
assert(#prompted == 1 and sent[rex][#sent[rex]].data.error, "restricted player was offered a paid random item")
print("super spin: blue-star draws", blue, "of 400")
print("super spin: erin got", sp.data.hero, "tier", market.tierOf(sp.data.hero))
print("market: dave bought", want, "spins", spins1, "->", dave:GetAttribute("spins"))
S.RunService.IsStudio = function() return false end
-- The owner's DuelDeveloper account plays every hero.
local dev = player(5, "DuelDeveloper")
S.Players.PlayerAdded:Fire(dev)
tick(0.1)
assert(dev:GetAttribute("offer") == "", "DuelDeveloper was asked to pick starters")
assert(#string.split(dev:GetAttribute("owned"), ",") > 100, "DuelDeveloper does not own every hero")
print("unlocks: DuelDeveloper owns", #string.split(dev:GetAttribute("owned"), ","))
print("unlocks: starters", carol:GetAttribute("owned"), "dave spun", got, "spins left", dave:GetAttribute("spins"))
print("server test ok")
