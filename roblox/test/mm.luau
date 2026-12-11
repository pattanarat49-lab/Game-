--!nocheck
-- Matchmaking across servers (out/server/matchmaking.luau) as in the published game: a fake shared
-- memory store, and the module loaded once per "server" (each with its own JobId and players).
-- lune run test/headless.luau mm
local T = _G.__TEST
local S = T.services
local serde = T.serde

local function signal()
	local s = { fns = {} }
	function s:Connect(fn) table.insert(self.fns, fn); return { Disconnect = function() end } end
	function s:Fire(...) for _, fn in self.fns do fn(...) end end
	return s
end

local now = 1000000
_G.__EXTRA.os = setmetatable({ time = function() return now end }, { __index = os })
_G.__EXTRA.Enum = { SortDirection = { Ascending = "Ascending", Descending = "Descending" } }

-- One memory store for every server (values copied as JSON, like the real one).
local maps = {}
local function copy(v) if v == nil then return nil end return serde.decode("json", serde.encode("json", v)) end
S.MemoryStoreService = {
	GetSortedMap = function(_, name)
		maps[name] = maps[name] or {}
		local m = maps[name]
		return {
			SetAsync = function(_, k, v, _, sortKey) m[k] = { value = copy(v), sortKey = sortKey }; return true end,
			GetAsync = function(_, k) local e = m[k]; if e then return copy(e.value), e.sortKey end return nil end,
			RemoveAsync = function(_, k) m[k] = nil end,
			GetSizeAsync = function() local n = 0; for _ in m do n += 1 end; return n end,
			UpdateAsync = function(_, k, fn)
				local new, sortKey = fn(m[k] and copy(m[k].value), m[k] and m[k].sortKey)
				if new ~= nil then m[k] = { value = copy(new), sortKey = sortKey } end
				return copy(new)
			end,
			GetRangeAsync = function(_, dir, count)
				local list = {}
				for k, e in m do table.insert(list, { key = k, value = copy(e.value), sortKey = e.sortKey }) end
				table.sort(list, function(a, b)
					if (a.sortKey or 0) ~= (b.sortKey or 0) then return (a.sortKey or 0) < (b.sortKey or 0) end
					return a.key < b.key
				end)
				while #list > count do table.remove(list) end
				return list
			end,
		}
	end,
}

local current
local teleports = {}
S.Players = {
	PlayerRemoving = signal(),
	PlayerAdded = signal(),
	GetPlayers = function() return current.players end,
	GetPlayerByUserId = function(_, id) for _, p in current.players do if p.UserId == id then return p end end end,
}
S.RunService = { Heartbeat = signal(), IsStudio = function() return false end, IsRunning = function() return true end, IsClient = function() return false end }
S.TeleportService = {
	TeleportInitFailed = signal(),
	TeleportAsync = function(_, placeId, players, options)
		table.insert(teleports, { from = current.job, placeId = placeId, players = players, id = options.ReservedServerId, data = options._data })
	end,
}
local guid = 0
S.HttpService = { GenerateGUID = function() guid += 1; return "match-" .. guid end }
_G.__EXTRA.Instance = {
	new = function(class)
		assert(class == "TeleportOptions", "matchmaking made a " .. class)
		local o = { ReservedServerId = "" }
		function o:SetTeleportData(d) self._data = d end
		return o
	end,
}
T.game.PlaceId = 4242

-- A server: the module (a fresh copy), its JobId, its players, what its clients were told.
local function server(job)
	local s = { job = job, players = {}, notes = {}, started = {} }
	current = s
	T.game.JobId = job
	_G.__WAITING = {}
	s.mm = T.load("out/server/matchmaking.luau")
	s.mm.startMatchmaking({
		notify = function(p, note) s.notes[p.UserId] = note end,
		startHere = function(queue, players) table.insert(s.started, { queue = queue, players = players }) end,
	})
	s.co = _G.__WAITING[1]
	_G.__WAITING = {}
	assert(s.co, "no matchmaking loop")
	return s
end
local function step(s)
	current = s
	T.game.JobId = s.job
	_G.__WAITING = {}
	local ok, err = coroutine.resume(s.co, 0)
	if not ok then error(err) end
	s.co = _G.__WAITING[1]
	_G.__WAITING = {}
end
local nextId = 0
local function join(s, name)
	nextId += 1
	local p = { UserId = nextId, Name = name, DisplayName = name }
	table.insert(s.players, p)
	return p
end
local function queue(s, p, q) current = s; T.game.JobId = s.job; s.mm.enqueue(p, q) end
local function stepAll(list) for _, s in list do step(s) end end

local A, B, C = server("A"), server("B"), server("C")
assert(A.mm.LIVE, "the test should run the published-game path")

-- 1v1: one player on A, one on B -> both teleported to the same reserved server
local alice, bob = join(A, "alice"), join(B, "bob")
queue(A, alice, "c1")
stepAll({ A, B, C })
assert(#teleports == 0, "1v1 with one player")
assert(A.notes[alice.UserId].state == "searching" and A.notes[alice.UserId].waiting == 1, "no queue count")
queue(B, bob, "c1")
stepAll({ A, B, C })
stepAll({ A, B, C })
print("1v1 teleports:", #teleports, teleports[1] and teleports[1].id, teleports[2] and teleports[2].id)
assert(#teleports == 2 and teleports[1].id == teleports[2].id and teleports[1].id ~= "", "1v1 players not sent to one match")
assert(teleports[1].data.mm == "c1" and teleports[1].data.n == 2 and teleports[1].placeId == 4242, "bad teleport data")
assert(A.notes[alice.UserId].state == "found" and B.notes[bob.UserId].state == "found", "not told a match was found")
assert(next(maps.riftborn_mm_c1) == nil, "queue not emptied")

-- Same server: no teleport, the match starts right there
teleports = {}
local c1, c2 = join(C, "c1"), join(C, "c2")
queue(C, c1, "c1"); queue(C, c2, "c1")
stepAll({ A, B, C })
assert(#teleports == 0 and #C.started == 1 and #C.started[1].players == 2, "same-server 1v1 should start here")

-- 3v3: six players on three servers -> one match of 6
local six = {}
for i = 1, 6 do
	local s = ({ A, B, C })[(i - 1) % 3 + 1]
	local p = join(s, "p" .. i)
	queue(s, p, "c3")
	table.insert(six, p)
	now += 1
end
stepAll({ A, B, C }); stepAll({ A, B, C })
local ids = {}
local sent = 0
for _, t in teleports do ids[t.id] = true; sent += #t.players; assert(t.data.mm == "c3" and t.data.n == 6, "bad 3v3 data") end
local n = 0
for _ in ids do n += 1 end
print("3v3 teleports:", #teleports, "players", sent, "matches", n)
assert(sent == 6 and n == 1, "3v3 should send all six to one match")

-- 3v3 with three players: waits, then starts with them after 30 s (bots fill)
teleports = {}
local three = {}
for i = 1, 3 do
	local s = ({ A, B, C })[i]
	local p = join(s, "q" .. i)
	queue(s, p, "c3")
	table.insert(three, p)
end
now += 10
stepAll({ A, B, C }); stepAll({ A, B, C })
assert(#teleports == 0, "3v3 started too early")
now += 25
stepAll({ A, B, C }); stepAll({ A, B, C })
sent = 0
for _, t in teleports do sent += #t.players; assert(t.data.n == 3, "short 3v3 should say 3 players") end
print("short 3v3: players sent", sent)
assert(sent == 3, "short 3v3 did not start")

-- One player alone in 3v3 never starts online (needs two real players); cancel leaves the queue
teleports = {}
local solo = join(A, "solo")
queue(A, solo, "c3")
now += 60
stepAll({ A, B, C })
assert(#teleports == 0, "3v3 started with one player")
current = A; T.game.JobId = "A"
A.mm.cancel(solo)
step(A) -- (the removal runs in task.spawn)
assert(next(maps.riftborn_mm_c3) == nil, "cancel did not leave the queue")
print("mm test ok")
