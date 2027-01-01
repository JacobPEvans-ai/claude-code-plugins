# testing — browser and UI test tooling.
{
  default = {
    enabled = true;
  };

  claudePlugins = [
    "browser-use@browser-use-skills"
    # playwright lives under claude-plugins-official's external_plugins/
    # not in a top-level marketplace named "playwright"
    "playwright@claude-plugins-official"
  ];

  skills = [
    "browser-use"
    "cloud"
    "open-source"
    "remote-browser"
    "playwright"
  ];

  claudeCommands = [ ];
}
