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
local image = lvgl.Image(root, { x = SOLAR_X, y = SOLAR_Y })
image:clear_flag(lvgl.FLAG.CLICKABLE)
image:add_flag(lvgl.FLAG.HIDDEN)

local values = {}
local displayed
local function minutes(hour, minute, fallback)
    if hour == nil or minute == nil then return fallback end
    return hour * 60 + minute
end

local function correction()
    local condition = values.weatherCurrentWeather
    if condition ~= 0 and condition ~= 1 then return nil end
    local now = minutes(values.timeHour, values.timeMinute)
    if not now then return nil end

    local rise = minutes(values.weatherCurrentSunRiseHour, values.weatherCurrentSunRiseMinute, FALLBACK_RISE)
    local set = minutes(values.weatherCurrentSunSetHour, values.weatherCurrentSunSetMinute, FALLBACK_SET)
    if rise == set then return nil end
    local daylight
    if rise < set then
        daylight = now >= rise and now < set
    else
        daylight = now >= rise or now < set
    end
    local nativeDaylight = now >= FALLBACK_RISE and now < FALLBACK_SET
    if daylight == nativeDaylight then return nil end

    local phase = daylight and "day" or "night"
    local clouds = condition == 1 and "partly" or "clear"
    return "solar-" .. phase .. "-" .. clouds .. ".png"
end

local function refresh()
    local filename = correction()
    if filename == displayed then return end
    if filename then
        image:set { src = directory .. filename }
        image:clear_flag(lvgl.FLAG.HIDDEN)
    else
        image:add_flag(lvgl.FLAG.HIDDEN)
    end
    displayed = filename
end

local function observe(key, maximum)
    local function receive(_, encoded)
        local value = type(encoded) == "number" and encoded / 256 or nil
        if not value or value < 0 or value > maximum or value % 1 ~= 0 then value = nil end
        values[key] = value
        refresh()
    end
    if type(dataman.get) == "function" then
        local read, value = pcall(dataman.get, key)
        if read and value ~= nil then receive(nil, value) end
    end
    pcall(dataman.subscribe, key, root, receive)
end

observe("timeHour", 23)
observe("timeMinute", 59)
observe("weatherCurrentSunRiseHour", 23)
observe("weatherCurrentSunRiseMinute", 59)
observe("weatherCurrentSunSetHour", 23)
observe("weatherCurrentSunSetMinute", 59)
observe("weatherCurrentWeather", 999)
