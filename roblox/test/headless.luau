--!nocheck
-- Runs the compiled game code (out/ + include/) outside Roblox with Lune, using a
-- tiny fake of the Roblox instance tree. Usage: lune run test/headless.luau [test]
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local process = require("@lune/process")
local serde = require("@lune/serde")

local ROOT = process.cwd .. "/"
local Node = {}
Node.__index = function(self, k)
	if Node[k] then return Node[k] end
	if k == "Parent" then return rawget(self, "_parent") end
	return self:FindFirstChild(k)
end
local function node(name, path, parent, class)
	return setmetatable({ Name = name, _path = path, _parent = parent, ClassName = class, _kids = {} }, Node)
end
function Node:FindFirstChild(name)
	return self._kids[name]
end
-- Build the tree up front (Lune's fs cannot be called inside metamethods).
local function scan(n, dir)
	for _, entry in fs.readDir(dir) do
		local p = dir .. "/" .. entry
		if fs.isDir(p) then
			local k = node(entry, p, n, "Folder")
			n._kids[entry] = k
			scan(k, p)
			if k._kids.init then k.ClassName = "ModuleScript"; k._src = k._kids.init._src end
		else
			local base = entry:match("^(.-)%.luau$") or entry:match("^(.-)%.lua$")
			if base then
				local k = node(base, nil, n, "ModuleScript")
				k._src = fs.readFile(p); k._file = p
				n._kids[base] = k
			end
		end
	end
end
function Node:WaitForChild(name)
	return self:FindFirstChild(name) or error("no child " .. name .. " in " .. tostring(self._path))
end
function Node:GetFullName() return self._file or self._path or self.Name end
function Node:FindFirstAncestorWhichIsA() return nil end
function Node:IsA(c) return self.ClassName == c end

local ReplicatedStorage = node("ReplicatedStorage", nil, nil, "Folder")
ReplicatedStorage._kids.rbxts_include = node("rbxts_include", ROOT .. "include", ReplicatedStorage, "Folder")
scan(ReplicatedStorage._kids.rbxts_include, ROOT .. "include")
ReplicatedStorage._kids.Riftborn = node("Riftborn", ROOT .. "out/shared", ReplicatedStorage, "Folder")
scan(ReplicatedStorage._kids.Riftborn, ROOT .. "out/shared")

local services = {
	ReplicatedStorage = ReplicatedStorage,
	RunService = { IsStudio = function() return false end, IsRunning = function() return false end, IsClient = function() return false end },
	HttpService = { JSONEncode = function(_, v) return serde.encode("json", v) end, JSONDecode = function(_, s) return serde.decode("json", s) end },
}
local game = { GetService = function(_, n) return services[n] or error("service " .. n) end, IsLoaded = function() return true end }

local cache = {}
local function fakeRequire(mod)
	if cache[mod] ~= nil then return cache[mod] end
	local src = mod._src
	local env = setmetatable({ script = mod, game = game, require = fakeRequire, typeof = type,
		warn = function(...) print("WARN", ...) end,
		task = { spawn = function(f, ...) return coroutine.wrap(f)(...) end, defer = function(f, ...) return coroutine.wrap(f)(...) end, wait = function() return 0 end, delay = function() end },
	}, { __index = _G })
	local fn = luau.load(src, { debugName = mod._file, environment = env })
	local result = fn()
	cache[mod] = result
	return result
end

local shared = ReplicatedStorage.Riftborn
local TS = fakeRequire(ReplicatedStorage.rbxts_include.RuntimeLib)
_G.__TEST = { TS = TS, shared = shared, require = fakeRequire, ROOT = ROOT }
local which = process.args[1] or "smoke"
_G.__ARGS = process.args
local m = node(which, nil, nil, "ModuleScript"); m._file = "test/" .. which; m._src = fs.readFile(ROOT .. "test/" .. which .. ".luau"); fakeRequire(m)
