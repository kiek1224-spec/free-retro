**"This project was built using what I call 'Vibe Coding'."**

**Free Retro**

**About**

Free Retro is a web-based retro gaming project built on EmulatorJS. The name comes from:

* **Free** = Freedom

* **Retro** = Retro Games

The goal of this project is simple:

Play retro games freely, anytime, anywhere, directly from a web browser. No installation, no complicated setup, just load a ROM and start playing.
**Why This Project Exists**

After using the web-based emulator service Afterplay, I realized how powerful browser-based gaming could be.

That experience inspired me to create Free Retro.

I wanted a retro gaming environment that works regardless of operating system, device, or location.

**Features**

**Web-Based Emulator**

* Runs directly in a web browser

* No installation required

* Works across operating systems

* PC and mobile support

**ROM Loading**

* Drag & Drop support

* Manual file selection support

* Automatic system detection

Supported systems:

* NES / Famicom

* SNES / Super Famicom

* Game Boy

* Game Boy Color

* Game Boy Advance

* Nintendo 64 (`.n64` `.z64` `.v64`)

* PlayStation (`.chd` `.cue` `.pbp` `.img` `.iso` — single-file disc images only; a `.cue` split into separate `.bin` tracks won't work since the loader only reads the one dropped file, so `.chd` is the recommended format)

* Sega Genesis / Mega Drive (`.md` `.gen` `.smd` `.sgd`)

* Sega Master System (`.sms`)

* Sega Game Gear (`.gg`)

All the extra cores (mupen64plus_next, pcsx_rearmed, genesis_plus_gx, smsplus) were already sitting in `data/cores/` from the original EmulatorJS vendor drop, so this was purely a `coreMap` change in `index.html` - no new binaries needed.

**Cloud Integration**

On [Free Retro](https://kiek1224-spec.github.io/free-retro/), select **Google Drive 연결** and authorize file access. Connect one provider at a time. Disconnect Dropbox before switching to Drive.

* Choose a local ROM or pick one with **Drive에서 롬 열기**. Selected ROMs are read only. Free Retro never uploads ROMs.
* F1 and Save State create snapshots. Esc backs up supported state and SRAM data before exiting. Wait for completion before closing the tab.
* Open the same ROM (matching content and system) with the same account to load the latest state and SRAM. Each snapshot is a separate file in My Drive / Free Retro. Older copies use storage until you remove them.
* The Google token lives in memory. Reconnect after reload, exit or expiry. Failed uploads fall back to local downloads. Check browser permissions for multiple downloads.
* Disconnect revokes the Google grant and leaves your save files intact. See [Drive setup and tests](DRIVE.md).

**Save Types**

**State Save**

* Forced emulator save state

* Filename-Date-Time.state

**SRM Save**

* Native in-game save data

* Filename.srm

**Hotkeys**

**F1**

* Create save state

* Save to the connected cloud or download locally

**ESC**

* Exit game

* Save state backup

* SRM backup

* Upload save data to Google Drive or Dropbox![ref1](Aspose.Words.a895ccb6-698b-4373-a34a-be21cf075d77.003.png)

**Dropbox Permissions**

Required permissions:

* account\_info.read

* files.metadata.read

* files.metadata.write

* files.content.read

* files.content.write

The application only accesses the FreeRetro App Folder. Please do not store unrelated files inside the folder.![](Aspose.Words.a895ccb6-698b-4373-a34a-be21cf075d77.005.png)

**Known Issues**

This project prioritizes functionality over perfection.

* ~~Duplicate SRM download may occur when pressing ESC.~~ Fixed: a save-in-progress guard now prevents overlapping save triggers (the vendored GameManager.js's exit handler was calling `saveSaveFiles()` twice back-to-back).

* ~~State save generated through ESC may miss timestamp information.~~ Fixed: all save paths now share one timestamp helper.

* Loading a file with an unsupported extension used to silently fall back to the NES core; it now shows an error instead.

**Development Philosophy**

This project was built using what I call: **"Grab-it-by-the-collar Vibe Coding."** The goal was never perfect architecture. The goal was simple:

If it runs, it wins.![](Aspose.Words.a895ccb6-698b-4373-a34a-be21cf075d77.007.png)

**Live Demo**

<https://kiek1224-spec.github.io/free-retro/#>
