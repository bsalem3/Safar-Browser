# Custom NSIS installer scripts

These scripts build Safar's custom installer (`setup.nsi`, `uninst.nsi`, `common.nsh`, `close.nsh`).

> **Note:** the scripts contain absolute paths from the original build machine
> (for example `/home/claude/safar/dist/...`). Change them to paths on your own machine before building.
> `npm run dist` does not use these scripts; it produces the standard electron-builder installer.
