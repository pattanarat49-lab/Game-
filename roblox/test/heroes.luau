--!nocheck
-- Draws the web game's skill aim guide (drawSkillGuide) for every hero's skills on a fake instance tree, to catch runtime errors.
local T = _G.__TEST
local S = T.services
local R = T.R

local function signal()
	local s = { fns = {} }
	function s:Connect(fn) table.insert(self.fns, fn); return { Disconnect = function() end } end
	function s:Fire(...) for _, fn in self.fns do fn(...) end end
	function s:Wait() end
	return s
end

local created = 0
local Fake = {}
local function fakeInstance(class)
	created += 1
	local self = { ClassName = class, Name = class, _kids = {}, _props = {}, _signals = {} }
	return setmetatable(self, Fake)
end
Fake.__index = function(self, k)
	if Fake[k] then return Fake[k] end
	local p = rawget(self, "_props")[k]
	if p ~= nil then return p end
	for _, c in rawget(self, "_kids") do if c.Name == k then return c end end
	if k == "Size" or k == "Position" then return R.Vector3.zero end
	if k == "BackgroundTransparency" or k == "Transparency" or k == "ImageTransparency" or k == "TextTransparency" then return 0 end
	-- Events: anything named like one gets a signal.
	if k:match("^On") or k:match("Began$") or k:match("Ended$") or k:match("Changed$") or k == "Activated" or k == "MouseButton1Click" or k:match("Moved$") then
		local sig = rawget(self, "_signals")[k] or signal()
		rawget(self, "_signals")[k] = sig
		return sig
	end
	return nil
end
Fake.__newindex = function(self, k, v)
	if k == "Parent" then
		local old = rawget(self, "_props").Parent
		if old then for i, c in rawget(old, "_kids") do if c == self then table.remove(rawget(old, "_kids"), i) break end end end
		if v then table.insert(rawget(v, "_kids"), self) end
	end
	rawget(self, "_props")[k] = v
end
function Fake:Destroy() self.Parent = nil end
function Fake:ClearAllChildren() for _, c in table.clone(rawget(self, "_kids")) do c.Parent = nil end end
function Fake:GetChildren() return table.clone(rawget(self, "_kids")) end
function Fake:GetDescendants()
	local out = {}
	local function walk(n) for _, c in rawget(n, "_kids") do table.insert(out, c); walk(c) end end
	walk(self)
	return out
end
function Fake:FindFirstChild(n) for _, c in rawget(self, "_kids") do if c.Name == n then return c end end end
function Fake:FindFirstChildOfClass(n) for _, c in rawget(self, "_kids") do if c.ClassName == n then return c end end end
function Fake:WaitForChild(n) return self:FindFirstChild(n) or error("WaitForChild " .. n) end
function Fake:Clone()
	local c = fakeInstance(rawget(self, "ClassName"))
	for k, v in rawget(self, "_props") do if k ~= "Parent" then rawget(c, "_props")[k] = v end end
	for _, kid in rawget(self, "_kids") do kid:Clone().Parent = c end
	return c
end
function Fake:GetFullName() return self.Name end
function Fake:GetAttribute(k) return rawget(self, "_attrs") and rawget(self, "_attrs")[k] end
function Fake:SetAttribute(k, v) if not rawget(self, "_attrs") then rawset(self, "_attrs", {}) end rawget(self, "_attrs")[k] = v end
function Fake:IsA(c) local k = rawget(self, "ClassName"); return k == c or (c == "BasePart" and (k == "Part" or k == "WedgePart" or k == "MeshPart")) or (c == "GuiObject" and (k == "Frame" or k == "TextLabel" or k == "ImageLabel")) end
_G.__EXTRA.Instance = { new = function(class, parent) local i = fakeInstance(class); if parent then i.Parent = parent end; return i end }
for _, n in { "Vector3", "Vector2", "CFrame", "Color3", "UDim", "UDim2", "Enum", "ColorSequence", "ColorSequenceKeypoint", "NumberSequence", "NumberSequenceKeypoint", "NumberRange", "Rect" } do _G.__EXTRA[n] = R[n] end


-- Server (as test/server.luau), its RemoteEvent captured.
local remote
local sent = {}
local realNew = _G.__EXTRA.Instance.new
_G.__EXTRA.Instance = { new = function(class, parent)
	if class == "RemoteEvent" and not remote then
		remote = { OnServerEvent = signal(), Name = "RemoteEvent" }
		function remote:FireClient(player, kind, data) if kind == "snap" then sent[player] = data end end
		return remote
	end
	return realNew(class, parent)
end }
S.Players = { PlayerRemoving = signal(), PlayerAdded = signal(), GetPlayers = function() return {} end }
S.DataStoreService = { GetDataStore = function() error("no data stores in a test") end }
S.TeleportService = { TeleportInitFailed = signal(), TeleportAsync = function() error("no teleports") end }
S.MemoryStoreService = { GetSortedMap = function() error("no memory stores") end }
S.HttpService = { GenerateGUID = function() return "guid" end, JSONEncode = S.HttpService.JSONEncode, JSONDecode = S.HttpService.JSONDecode }
S.RunService = { Heartbeat = signal(), RenderStepped = signal(), IsStudio = function() return false end, IsRunning = function() return false end, IsClient = function() return false end }
S.Workspace = fakeInstance("Workspace")
S.TweenService = { Create = function() return { Play = function() end } end }
_G.__EXTRA.TweenInfo = { new = function(...) return { ... } end }
S.ServerScriptService = T.node("ServerScriptService", nil, nil, "Folder")
do
	local f = T.node("Riftborn", T.ROOT .. "out/server", S.ServerScriptService, "Folder")
	S.ServerScriptService._kids.Riftborn = f
	T.scan(f, T.ROOT .. "out/server")
end
T.load("out/server/main.server.luau")
local clientFolder = T.node("Riftborn", T.ROOT .. "out/client", nil, "Folder")
T.scan(clientFolder, T.ROOT .. "out/client")
local worldMod = T.require(clientFolder._kids.world)
local game = T.require(T.shared._kids.gen._kids.game)
T.require(T.shared._kids.webphaser).FX_DEBUG.on = true

local only = _G.__ARGS[2]
local failed, n = {}, 0
for i, id in game.HERO_IDS do
	if only and id ~= only then continue end
	local who = { UserId = 1000 + i, DisplayName = "T", Name = "T", SetAttribute = function() end, GetAttribute = function() return nil end }
	local bot = game.HERO_IDS[(i % #game.HERO_IDS) + 1]
	casts = "?"
	local ok, err = pcall(function()
		remote.OnServerEvent:Fire(who, "join", { mode = "duel", hero = id, botHero = bot, botLevel = 1 })
		local view = worldMod.WorldView.new()
		local foeView = worldMod.WorldView.new()
		hiddenFrames, looks = 0, {}
		local t = 0
		for step = 1, 60 * 9 do
			local snap = sent[who]
			local me = snap and snap.you
			if step % 3 == 0 then
				-- aim at the bot, attack, cast both skills in turn, charge 3s
				local aim = 0
				if snap then
					local mx, my, bx, by
					for _, r in snap.players do
						if r[1] == me then mx, my = r[4], r[5] elseif r[1] == "bot" then bx, by = r[4], r[5] end
					end
					if mx and bx then aim = math.atan2(by - my, bx - mx) end
				end
				local ph = step % 120
				remote.OnServerEvent:Fire(who, "input", { left = false, right = ph > 90, up = false, down = false, aim = aim, shoot = true, dash = false,
					skill = ph < 6, skill2 = ph >= 60 and ph < 66, charge2 = 3, reach = 0.7 })
			end
			S.RunService.Heartbeat:Fire(1 / 60)
			snap = sent[who]
			if snap and step % 3 == 0 then
				view:apply(snap)
				local asFoe = table.clone(snap); asFoe.you = "bot"
				foeView:apply(asFoe)
				local hv = foeView.heroes[snap.you] or (foeView.heroes.get and foeView.heroes:get(snap.you))
				if not hv then hiddenFrames += 1 else looks[hv.look .. (hv.scale ~= 1 and ("x" .. hv.scale) or "")] = true end
			end
			t += 1 / 60
			if snap then view:step(snap.t - 0.1, 1 / 60, { 300, 200, 700, 400 }, snap.you, nil) end
		end
		local last = sent[who]
		for _, r in last.players do if r[1] == last.you then casts = ("atk %d q %d e %d"):format(r[19], r[20], r[21]) end end
		view:destroy()
		foeView:destroy()
		local l = {}
		for k in looks do table.insert(l, k) end
		table.sort(l)
		casts ..= (" | hidden from foe %d/180 | looks %s"):format(hiddenFrames, table.concat(l, ","))
		remote.OnServerEvent:Fire(who, "leave", {})
		S.Players.PlayerRemoving:Fire(who)
	end)
	n += 1
	if not ok then table.insert(failed, id .. ": " .. tostring(err)) end
	print(("%-14s %s %s"):format(id, ok and "ok" or ("FAILED " .. tostring(err)), casts))
end
print(("hero fx test: %d heroes, %d failed, %d instances"):format(n, #failed, created))
