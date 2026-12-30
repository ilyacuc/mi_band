local overlay = lvgl.Image(root, { x = GAUGE_X, y = GAUGE_Y })
overlay:clear_flag(lvgl.FLAG.CLICKABLE)
overlay:add_flag(lvgl.FLAG.HIDDEN)

local steps, target
local displayed

local function refresh()
    local filename
    if steps and target then
        if steps > 2 * target then
            local frame = math.floor((steps - 2 * target) * FRAME_COUNT / target)
            filename = string.format("step-neon-%02d.png", math.max(1, math.min(FRAME_COUNT, frame)))
        elseif steps > target then
            local frame = math.floor((steps - target) * FRAME_COUNT / target)
            if frame > 0 then filename = string.format("step-red-%02d.png", frame) end
        end
    end
    if filename == displayed then return end
    if filename then
        overlay:set { src = directory .. filename }
        overlay:clear_flag(lvgl.FLAG.HIDDEN)
    else
        overlay:add_flag(lvgl.FLAG.HIDDEN)
    end
    displayed = filename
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
