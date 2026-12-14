vim.api.nvim_create_user_command("TodoTasks", function(args)
  require("todo").open(args.args ~= "" and args.args or nil)
end, { nargs = "?", complete = "dir", desc = "Tasks from the TODO.md lists" })
