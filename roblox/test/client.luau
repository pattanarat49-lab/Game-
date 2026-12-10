--!nocheck
-- Runs the Roblox client scripts against a fake instance tree (Lune's Roblox datatypes,
-- table-based Instances): builds the menu, joins a Bot Duel through the real server script,
-- and renders a few seconds of snapshots, to catch runtime errors in the client code.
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
function Fake:IsA(c) return self.ClassName == c end
function Fake:Clone()
	local c = fakeInstance(rawget(self, "ClassName"))
	for k, v in rawget(self, "_props") do if k ~= "Parent" then rawget(c, "_props")[k] = v end end
	for _, kid in rawget(self, "_kids") do kid:Clone().Parent = c end
	return c
end
function Fake:GetFullName() return self.Name end

-- Server side, wired straight to the client's RemoteEvent.
local serverRemote
local clientRemote = fakeInstance("RemoteEvent")
local localPlayer = { UserId = 7, DisplayName = "Tester", Name = "Tester" }
local pgui = fakeInstance("PlayerGui"); pgui.Name = "PlayerGui"
localPlayer.WaitForChild = function(_, n) return pgui end
local fxHero, fxStep = nil, 0
function clientRemote:FireServer(kind, data)
	-- The effects pass (below) plays every hero: it picks the hero and keeps attacking and casting.
	if fxHero and kind == "join" then data.hero = fxHero.me; data.botHero = fxHero.bot end
	if fxHero and kind == "input" then
		data.shoot = true
		data.skill = fxStep % 40 < 4
		data.skill2 = fxStep % 40 >= 20 and fxStep % 40 < 24
		data.charge2 = 3
	end
	serverRemote.OnServerEvent:Fire(localPlayer, kind, data)
end

_G.__EXTRA.Instance = {
	new = function(class, parent)
		if class == "RemoteEvent" and not serverRemote then
			serverRemote = fakeInstance("RemoteEvent")
			function serverRemote:FireClient(_, kind, data) clientRemote.OnClientEvent:Fire(kind, data) end
			return serverRemote
		end
		local i = fakeInstance(class)
		if parent then i.Parent = parent end
		return i
	end,
}
for _, n in { "Vector3", "Vector2", "CFrame", "Color3", "UDim", "UDim2", "Enum" } do _G.__EXTRA[n] = R[n] end
_G.__EXTRA.TweenInfo = { new = function(...) return { ... } end }

local heartbeat, render = signal(), signal()
S.RunService = { Heartbeat = heartbeat, RenderStepped = render, IsStudio = function() return false end, IsRunning = function() return false end, IsClient = function() return false end }
localPlayer.GetNetworkPing = function() return 0.05 end
S.Players = { PlayerRemoving = signal(), LocalPlayer = localPlayer }
S.StarterGui = { SetCoreGuiEnabled = function() end }
S.TweenService = { Create = function() return { Play = function() end } end }
local camera = fakeInstance("Camera")
camera.ViewportSize = Vector2.new(1280, 720)
S.Workspace = fakeInstance("Workspace"); S.Workspace.CurrentCamera = camera
S.UserInputService = { TouchEnabled = true, KeyboardEnabled = false, InputBegan = signal(), InputEnded = signal(), TouchMoved = signal(), TouchEnded = signal(),
	IsKeyDown = function() return false end, GetMouseLocation = function() return R.Vector2.new(400, 300) end }
S.GuiService = { GetGuiInset = function() return R.Vector2.zero end }
_G.__EXTRA.task = { delay = function() end, spawn = function(f, ...) f(...) end, wait = function() end }

T.load("out/server/main.server.luau")
T.require(T.shared._kids.webphaser).FX_DEBUG.on = true
-- The client finds the RemoteEvent the server made in ReplicatedStorage.
S.ReplicatedStorage._kids.RiftbornNet = clientRemote
local clientFolder = T.node("Riftborn", T.ROOT .. "out/client", nil, "Folder")
T.scan(clientFolder, T.ROOT .. "out/client")
T.require(clientFolder._kids["main.client"])
print("menu built:", created, "instances")

-- Find the menu's mode buttons and PLAY, and press them like a player would.
local function find(root, pred, out)
	out = out or {}
	if pred(root) then table.insert(out, root) end
	for _, c in rawget(root, "_kids") do find(c, pred, out) end
	return out
end
local function click(textValue)
	local b = find(pgui, function(i) return i.ClassName == "TextButton" and i.Text == textValue end)[1]
	assert(b, "no button " .. textValue)
	b.Activated:Fire()
end

local modes = { "Bot Duel", "Training", "Classic 3v3", "Battle Royale", "Tutorial", "Sunken Temple" }
for _, mode in modes do
	click(mode)
	click("PLAY")
	local touchUi = find(pgui, function(i) return i.ClassName == "TextButton" and i.Text == "ATK" end)[1]
	for step = 1, 240 do
		if step == 30 then touchUi.InputBegan:Fire({ UserInputType = R.Enum.UserInputType.Touch }) end
		if step == 90 then touchUi.InputEnded:Fire({ UserInputType = R.Enum.UserInputType.Touch }) end
		heartbeat:Fire(1 / 60)
		render:Fire(1 / 60)
	end
	local world = S.Workspace:FindFirstChild("RiftbornWorld")
	local parts = world and #find(world, function(i) return i.ClassName == "Part" end) or 0
	local hud = pgui:FindFirstChild("RiftbornHud")
	local top = find(hud, function(i) return i.ClassName == "TextLabel" and i.TextSize == 18 end)[1]
	print(("%-14s parts %4d  top: %s  camera: %s"):format(mode, parts, top and top.Text or "?", tostring(camera.CFrame and camera.CFrame.Position)))
	click("MENU")
end
print("client test ok,", created, "instances made")

-- Effects pass: every hero attacks and casts both skills in a Bot Duel, so the web game's effect
-- code (shots, swings, skills, zones) runs for all of them.
if _G.__ARGS[2] == "fx" then
	local serde = T.serde
	local kinds = serde.decode("json", T.fs.readFile(T.ROOT .. "tools/kinds.json"))
	local heroes = {}
	for id in kinds do table.insert(heroes, id) end
	table.sort(heroes)
	local only = _G.__ARGS[3]
	local failed = {}
	for i, id in heroes do
		if not only or id == only then
			fxHero = { me = id, bot = heroes[(i % #heroes) + 1] }
			local ok, err = pcall(function()
				click("Bot Duel")
				click("PLAY")
				for step = 1, 200 do
					fxStep = step
					heartbeat:Fire(1 / 60)
					render:Fire(1 / 60)
				end
			end)
			local world = S.Workspace:FindFirstChild("RiftbornWorld")
			if only and world then
				-- Probe: everything big on screen (Frames over 150 GUI px, billboards over 12 studs).
				for _, d in find(world, function(x) return x.ClassName == "Frame" or x.ClassName == "BillboardGui" end) do
					local sz = rawget(d, "_props").Size
					if sz and ((d.ClassName == "Frame" and (sz.X.Offset > 150 or sz.Y.Offset > 150)) or (d.ClassName == "BillboardGui" and (sz.X.Scale > 12 or sz.Y.Scale > 12))) then
						local chain, n = {}, d
						while n and #chain < 6 do table.insert(chain, n.Name .. "(" .. n.ClassName .. ")"); n = rawget(n, "_props").Parent end
						local corner = d:FindFirstChildOfClass("UICorner") ~= nil
						print("  big", tostring(sz), "visible", tostring(rawget(d, "_props").Visible), "bgT", tostring(rawget(d, "_props").BackgroundTransparency), "corner", corner, table.concat(chain, " < "))
					end
				end
			end
			if only and world then
				for _, sg in find(world, function(x) return x.ClassName == "SurfaceGui" or x.ClassName == "BillboardGui" end) do
					local n, x0, y0, x1, y1 = 0, 1e9, 1e9, -1e9, -1e9
					for _, f in find(sg, function(x) return x.ClassName == "Frame" and rawget(x, "_props").Visible ~= false and (rawget(x, "_props").BackgroundTransparency or 0) < 1 end) do
						local pos = rawget(f, "_props").Position
						if pos then
							n += 1
							x0 = math.min(x0, pos.X.Offset + pos.X.Scale * 1000); y0 = math.min(y0, pos.Y.Offset + pos.Y.Scale * 1000)
							x1 = math.max(x1, pos.X.Offset + pos.X.Scale * 1000); y1 = math.max(y1, pos.Y.Offset + pos.Y.Scale * 1000)
						end
					end
					local par = rawget(sg, "_props").Parent
					local sz = rawget(sg, "_props").Size
					if n > 20 then print("  gui", sg.ClassName, par and par.Name, n, "frames, box", math.floor(x0), math.floor(y0), math.floor(x1), math.floor(y1), "size", tostring(sz)) end
				end
			end
			local guis = world and #find(world, function(x) return x.ClassName == "BillboardGui" end) or 0
			if not ok then table.insert(failed, id .. ": " .. tostring(err)) end
			print(("%-14s %s  billboards %d"):format(id, ok and "ok" or "FAILED", guis))
			pcall(click, "MENU")
		end
	end
	print(#failed == 0 and "fx test ok" or ("fx test: " .. #failed .. " heroes failed"))
	for _, f in failed do print("  " .. f) end
end
