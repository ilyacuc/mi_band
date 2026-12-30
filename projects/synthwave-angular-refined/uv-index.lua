local key = "weatherCurrentUVIndex"
local image = lvgl.Image(root, { x = UV_X, y = UV_Y })
image:clear_flag(lvgl.FLAG.CLICKABLE)
image:add_flag(lvgl.FLAG.HIDDEN)

local displayed
local function receive(_, encoded)
    local value = type(encoded) == "number" and encoded / 256 or nil
    if not value or value < UV_MIN or value > UV_MAX or value % 1 ~= 0 then value = nil end
    if value == displayed then return end
    if value then
        image:set { src = directory .. string.format("uv-%d.png", value) }
        image:clear_flag(lvgl.FLAG.HIDDEN)
    else
        image:add_flag(lvgl.FLAG.HIDDEN)
    end
    displayed = value
end

if type(dataman.get) == "function" then
    local read, value = pcall(dataman.get, key)
    if read then receive(nil, value) end
end
pcall(dataman.subscribe, key, root, receive)
