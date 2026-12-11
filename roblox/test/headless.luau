--!nocheck
-- Runs the compiled game code (out/ + include/) outside Roblox with Lune, using a
-- tiny fake of the Roblox instance tree. Usage: lune run test/headless.luau [test]
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local process = require("@lune/process")
local serde = require("@lune/serde")
local robloxLib = require("@lune/roblox")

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
local nm = node("node_modules", nil, ReplicatedStorage._kids.rbxts_include, "Folder")
ReplicatedStorage._kids.rbxts_include._kids.node_modules = nm
local scope = node("@rbxts", ROOT .. "node_modules/@rbxts", nm, "Folder")
nm._kids["@rbxts"] = scope
local svc = node("services", ROOT .. "node_modules/@rbxts/services", scope, "ModuleScript")
svc._src = fs.readFile(ROOT .. "node_modules/@rbxts/services/init.lua")
scope._kids.services = svc
ReplicatedStorage._kids.Riftborn = node("Riftborn", ROOT .. "out/shared", ReplicatedStorage, "Folder")
scan(ReplicatedStorage._kids.Riftborn, ROOT .. "out/shared")

local services = {
	ReplicatedStorage = ReplicatedStorage,
	RunService = { IsStudio = function() return false end, IsRunning = function() return false end, IsClient = function() return false end },
	HttpService = { JSONEncode = function(_, v) return serde.encode("json", v) end, JSONDecode = function(_, s) return serde.decode("json", s) end },
}
local game = { GetService = function(_, n) return services[n] or error("service " .. n) end, IsLoaded = function() return true end,
	PlaceId = 0, JobId = "test-job", PrivateServerId = "", PrivateServerOwnerId = 0 }
_G.__WAITING = {}

local std = { ipairs = ipairs, pairs = pairs, next = next, select = select, type = type, typeof = typeof, tostring = tostring, tonumber = tonumber,
	setmetatable = setmetatable, getmetatable = getmetatable, rawget = rawget, rawset = rawset, rawequal = rawequal, rawlen = rawlen,
	error = error, assert = assert, pcall = pcall, xpcall = xpcall, unpack = unpack, table = table, string = string, math = math,
	coroutine = coroutine, os = os, utf8 = utf8, bit32 = bit32, buffer = buffer, print = print, require = require, debug = debug,
	setfenv = setfenv, getfenv = getfenv, newproxy = newproxy, gcinfo = gcinfo, _G = _G }
local cache = {}
local function fakeRequire(mod)
	if cache[mod] ~= nil then return cache[mod] end
	local src = mod._src
	local env = setmetatable({ script = mod, game = game, require = fakeRequire, typeof = type,
		warn = function(...) print("WARN", ...) end,
		task = { spawn = function(f, ...) return coroutine.wrap(f)(...) end, defer = function(f, ...) return coroutine.wrap(f)(...) end, wait = function(n)
			-- task.wait(seconds) inside a spawned loop: park it until the test calls T.wake() (task.wait() runs on).
			if n and n > 0 and coroutine.isyieldable() then table.insert(_G.__WAITING, coroutine.running()); return coroutine.yield() end
			return 0
		end, delay = function() end },
	}, { __index = function(_, k)
		local extra = rawget(_G, "__EXTRA")
		if extra and extra[k] ~= nil then return extra[k] end
		local g = rawget(_G, k)
		if g ~= nil then return g end
		return std[k]
	end })
	local fn = luau.load(src, { debugName = mod._file, environment = env, injectGlobals = false })
	local result = fn()
	cache[mod] = result
	return result
end

local shared = ReplicatedStorage.Riftborn
local TS = fakeRequire(ReplicatedStorage.rbxts_include.RuntimeLib)
_G.__EXTRA = {}
_G.__TEST = { game = game,
	wake = function()
		local list = _G.__WAITING
		_G.__WAITING = {}
		for _, co in list do
			local ok, err = coroutine.resume(co, 0)
			if not ok then error(err) end
		end
	end,
	scan = scan, R = robloxLib, serde = serde, TS = TS, shared = shared, require = fakeRequire, ROOT = ROOT, services = services, node = node, fs = fs,
	load = function(path)
		local m = node(path, nil, nil, "ModuleScript")
		m._file = path
		m._src = fs.readFile(ROOT .. path)
		return fakeRequire(m)
	end }
local which = process.args[1] or "smoke"
_G.__ARGS = process.args
local m = node(which, nil, nil, "ModuleScript"); m._file = "test/" .. which; m._src = fs.readFile(ROOT .. "test/" .. which .. ".luau"); fakeRequire(m)
