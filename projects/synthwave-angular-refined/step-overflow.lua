local lvgl = require("lvgl")
local ok, dataman = pcall(require, "dataman")
if not ok then return end

local root = lvgl.Object(nil, {
    x = 0, y = 0, w = lvgl.HOR_RES(), h = lvgl.VER_RES(),
    bg_opa = lvgl.OPA(0), border_width = 0, pad_all = 0,
})
root:clear_flag(lvgl.FLAG.SCROLLABLE)
root:clear_flag(lvgl.FLAG.CLICKABLE)
root:add_flag(lvgl.FLAG.EVENT_BUBBLE)

local directory = SCRIPT_PATH or ""
local overlay = lvgl.Image(root, { x = GAUGE_X, y = GAUGE_Y })
overlay:clear_flag(lvgl.FLAG.CLICKABLE)
overlay:add_flag(lvgl.FLAG.HIDDEN)

local steps, target
local displayed = 0

local function refresh()
    local frame = 0
    if steps and target and steps > target then
        frame = 1 + math.min(FRAME_COUNT, math.floor((steps - target) * FRAME_COUNT / target))
    end
    if frame == displayed then return end
    if frame == 0 then
        overlay:add_flag(lvgl.FLAG.HIDDEN)
    else
        overlay:set { src = directory .. string.format("step-red-%02d.png", frame) }
        overlay:clear_flag(lvgl.FLAG.HIDDEN)
    end
    displayed = frame
end

local function observe(key, minimum, onValue)
    local function receive(_, encoded)
        local value
        if type(encoded) == "number" and encoded >= minimum * 256 and encoded <= 1000000 * 256 then
            value = math.floor(encoded / 256)
        end
        onValue(value)
        refresh()
    end
    if type(dataman.get) == "function" then
        local read, value = pcall(dataman.get, key)
        if read and value ~= nil then receive(nil, value) end
    end
    pcall(dataman.subscribe, key, root, receive)
end

observe("healthStepCount", 0, function(value) steps = value end)
observe("healthStepTarget", 1, function(value) target = value end)
