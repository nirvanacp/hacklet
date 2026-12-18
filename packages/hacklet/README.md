<!-- Written by scripts/package-readme.mjs from the repository README.md. Edit that file instead. -->
# Hacklet

Hacklet lets you build an Android applet for a website you use, even if the site has no public API. You write the screens you want in your favorite web framework. [Moksha](https://github.com/nirvanacp/moksha) runs the applet on your phone.

Suppose you want to organize Hacker News stories into folders. Your applet can read the headlines on the page, add a **Save to folder** button to each story and keep the folders on your phone. You can leave the original sign-in and comment pages alone. They open in the same session, so you can build one screen at a time.

[See the Hacker News applet in Moksha](https://github.com/nirvanacp/moksha#moksha-in-action).

## Quick start

With Node.js 24.15.0 or later, create a starter project for Hacker News.

```sh
npx hacklet@0.0.6 applet create my-reader --origin https://news.ycombinator.com
cd my-reader
npm install
```

The starter gives you a project to customize. To try it on Android, follow the [setup and installation guide](https://github.com/nirvanacp/hacklet/blob/main/factory/applets/guides/getting-started.md). You'll need Android's `adb` tool and [Moksha Dev](https://github.com/nirvanacp/moksha/releases), which installs alongside Moksha.

You can write the applet yourself or give a coding agent this request inside the project.

> Read hacklet/AGENTS.md. Show me the top Hacker News stories. Let me save a story to a folder and find it later in a Saved tab.

[SDK reference](https://github.com/nirvanacp/hacklet/blob/main/factory/applets/guides/sdk-reference.md) · [Contributing](https://github.com/nirvanacp/hacklet/blob/main/CONTRIBUTING.md) · [MIT license](https://github.com/nirvanacp/hacklet/blob/main/LICENSE)
