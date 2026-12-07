// settings.gradle.kts — app monorepo
//
// Plugin resolution order: mavenLocal (for `publishToMavenLocal` dev builds
// of build-tools) → GitHub Packages Maven → gradle plugin portal → mavenCentral.
// Never via `includeBuild` of a sibling repo path: dev iteration goes through
// `./gradlew publishToMavenLocal` from build-tools so CI and local resolve
// the artifact the same way.

pluginManagement {
    repositories {
        mavenLocal()
        maven {
            url = uri("https://maven.pkg.github.com/zerobias-org/util")
            credentials {
                username = System.getenv("GITHUB_ACTOR")?.takeIf(String::isNotBlank) ?: "zerobias-org"
                // `?:` only falls through on null, not on an empty string. CI can export
                // READ_TOKEN set-but-empty, which would short-circuit the fallback and
                // auth with a blank password (401 → "plugin not found"). Skip blanks so a
                // later valid token (e.g. NPM_TOKEN) is used.
                password = listOf("READ_TOKEN", "NPM_TOKEN", "GITHUB_TOKEN")
                    .firstNotNullOfOrNull { System.getenv(it)?.takeIf(String::isNotBlank) } ?: ""
            }
        }
        gradlePluginPortal()
        mavenCentral()
    }
    plugins {
        id("zb.workspace") version "1.+"
        id("zb.base") version "1.+"
        id("zb.content") version "1.+"
    }
}

rootProject.name = "apps"

// An app is a Gradle project when it has a build.gradle.kts, at package/<org>/<app>/build.gradle.kts: always two
// levels down, which is also where the deploy looks for an app. The two levels are listed, not walked: an app's
// node_modules is large, and a package in it can ship a build.gradle.kts of its own.
val packageDir = file("package")
packageDir.listFiles { dir -> dir.isDirectory }?.sortedBy { it.name }?.forEach { org ->
    org.listFiles { dir -> dir.isDirectory && dir.resolve("build.gradle.kts").isFile }?.sortedBy { it.name }?.forEach { app ->
        include("${org.name}:${app.name}")
        project(":${org.name}:${app.name}").projectDir = app
    }
}
