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
_G.__EXTRA.Instance = { new = function(class, parent) local i = fakeInstance(class); if parent then i.Parent = parent end; return i end }
for _, n in { "Vector3", "Vector2", "CFrame", "Color3", "UDim", "UDim2", "Enum", "ColorSequence", "ColorSequenceKeypoint", "NumberSequence", "NumberSequenceKeypoint", "NumberRange", "Rect" } do _G.__EXTRA[n] = R[n] end
S.Workspace = fakeInstance("Workspace")
S.RunService.Heartbeat = signal()
S.RunService.RenderStepped = signal()

local webfx = T.load("out/client/webfx.luau")
local game = T.require(T.shared._kids.gen._kids.game)
local folder = fakeInstance("Folder")
local fx = webfx.WebFx.new(folder)
local n, failed = 0, {}
for _, id in game.HERO_IDS do
	local h = game.heroOf(id)
	for _, sk in { h.skill, h.skill2 } do
		if sk then
			for _, stage in { "classic", "duel" } do
				for _, aim in { 0, 2.1 } do
					local ok, err = pcall(webfx.drawGuide, fx, { skill = sk, heroRange = h.range, x = 600, y = 400, aim = aim, reach = 0.7, charging = true, charge2 = 1, chargeFull = 2, stage = stage, map = 0 }, { 300, 200, 600, 400 }, 2.3)
					n += 1
					if not ok then table.insert(failed, id .. " " .. sk.name .. ": " .. tostring(err)) end
				end
			end
		end
	end
end
webfx.drawGuide(fx, nil, { 300, 200, 600, 400 }, 2.3)
for _, f in failed do print("FAIL", f) end
print(("guide test: %d drawn, %d failed, %d instances"):format(n, #failed, created))
assert(#failed == 0, "guide test failed")
local function shown()
	local c = 0
	for _, d in folder:GetDescendants() do
		local pr = rawget(d, "_props")
		if d.ClassName == "Frame" and pr.Visible ~= false and (pr.BackgroundTransparency or 0) < 1 then c += 1 end
	end
	return c
end
local h = game.heroOf(game.HERO_IDS[1])
webfx.drawGuide(fx, { skill = h.skill, heroRange = h.range, x = 600, y = 400, aim = 0, reach = 1, charging = false, charge2 = 0, chargeFull = 2, stage = "duel", map = 0 }, { 300, 200, 600, 400 }, 2.3)
local on = shown()
webfx.drawGuide(fx, nil, { 300, 200, 600, 400 }, 2.3)
print(("%s %s: %d guide pieces shown, %d after letting go"):format(h.name, h.skill.name, on, shown()))
assert(on > 0, "guide drew nothing")
