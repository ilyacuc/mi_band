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
