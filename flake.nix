{
  description = "Agent-friendly 3D modeling workspace — Sculta, Nix, Node";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs = { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      forAll = f: nixpkgs.lib.genAttrs systems (system: f (import nixpkgs { inherit system; }));
      node = pkgs: pkgs.nodejs_22;
      mkApp = pkgs: name: command: {
        type = "app";
        program = "${pkgs.writeShellScriptBin "sculta-${name}" ''
          set -euo pipefail
          export PATH="${node pkgs}/bin:${pkgs.cloudflared}/bin:$PATH"

          if [ ! -d node_modules ]; then
            echo "Installing Node dependencies (first run)…" >&2
            npm install --no-fund --no-audit >&2
            echo >&2
          fi

          ${command}
        ''}/bin/sculta-${name}";
      };
    in
    {
      devShells = forAll (pkgs: {
        default = pkgs.mkShell {
          packages = [ (node pkgs) pkgs.cloudflared pkgs.gh ];
          # Keep stdout clean: the MCP server is launched through `nix develop`.
          shellHook = ''
            {
              echo "Sculta 3D workspace"
              echo "  node $(node --version) / npm $(npm --version)"
              echo
              echo "  npm run new -- my-part      # scaffold projects/my-part"
              echo "  npm run build -- my-part    # GLB, STL, 3MF, PNG, SVG"
              echo "  npm run print -- my-part    # build + printability check"
              echo "  npm run view                # workspace + viewer on :8123"
              echo "  npm run tunnel              # public trycloudflare URL (ask first)"
              echo "  npm run mcp                 # Sculta MCP server (stdio)"
              echo
            } >&2
          '';
        };
      });

      apps = forAll (pkgs: {
        install = mkApp pkgs "install" "npm install --no-fund --no-audit";
        new = mkApp pkgs "new" ''npm run new -- "$@"'';
        build = mkApp pkgs "build" ''npm run build -- "$@"'';
        print = mkApp pkgs "print" ''npm run print -- "$@"'';
        view = mkApp pkgs "view" "npm run view";
        tunnel = mkApp pkgs "tunnel" "npm run tunnel";
        mcp = mkApp pkgs "mcp" "./scripts/mcp.sh";
        spec = mkApp pkgs "spec" "npm run spec";
      });

      formatter = forAll (pkgs: pkgs.nixfmt-rfc-style);
    };
}
