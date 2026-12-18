import com.fasterxml.jackson.databind.ObjectMapper
import com.github.gradle.node.npm.task.NpmTask
import com.zerobias.buildtools.content.SchemaPrimitives
import com.zerobias.buildtools.tasks.NeonDataloaderTask

// An app with a build.gradle.kts (`plugins { id("zb.content") }`) is a platform app package, and zb.content gives
// it the lifecycle of the platform's other content. This script adds what only an app has: its install, build and
// tests, the staging of the part the platform loads, and the validator. See "zbb and Gradle" in AGENTS.md.
// An app without a build.gradle.kts is not a Gradle project, and nothing here touches it.

plugins {
    id("zb.workspace")
}

group = "com.zerobias.app"

/** The npm scope of this repo's app packages: the scope of `name` in zbb.yaml, the one place each repo sets it. */
val packageScope: String = Regex("""^name:\s*["'](@[^/"']+)/""", RegexOption.MULTILINE)
    .find(rootDir.resolve("zbb.yaml").readText())?.groupValues?.get(1)
    ?: error("zbb.yaml: name must be \"@<scope>/app\"")

/** What a platform app package is named and coded, from its two folders: package/<org>/<app>/. */
fun appIdentity(dir: File): Pair<String, String> {
    val org = dir.parentFile.name
    val segment = dir.name.replace('-', '_')
    return "$packageScope/app-$org-$segment" to "$org.$segment.app"
}

/**
 * Checks what the dataloader, which the gate also runs, cannot or does not check of the app package [proj]:
 *
 * - The folder, the npm name and `zerobias.package` agree. The dataloader never reads the npm name and has no view
 *   of the folder, so a wrong name would publish under another package.
 * - The files a package needs are there, so a missing one fails in a second and not after a database branch is made.
 * - `zerobias.orgId` and `zerobias.visibility` make sense together. They decide who is offered the app, and a typo
 *   must not publish an org's app as a public one.
 * - `zerobias.orgId` sits where `zbb publishOrg` finds it: it reads the org with a pattern that stops at the first
 *   `}` inside the zerobias section, so an id after `nav` is not seen.
 */
fun validateApp(proj: Project) {
    val dir = proj.projectDir
    val tag = "[app-validator] ${proj.path}"

    for (name in listOf("package.json", "index.yml", ".npmrc")) {
        require(dir.resolve(name).isFile) { "$tag $name missing in ${dir.path}" }
    }
    require(dir.resolve("nav/app").isDirectory) {
        "$tag nav/app missing in ${dir.path}: `npm run gen:nav` writes nav/ once the app has a page (scripts/add-page.mjs)"
    }
    require(dir.resolve("metadata").isDirectory) { "$tag metadata/ missing in ${dir.path}" }

    val pkg = SchemaPrimitives.parseJson(dir.resolve("package.json"))
    val (expectedName, expectedCode) = appIdentity(dir)
    SchemaPrimitives.requirePackageIdentity(pkg, expectedName, expectedCode, "$tag package.json")
    require(SchemaPrimitives.getPath(pkg, "zerobias.import-artifact") == "app") {
        "$tag package.json zerobias.import-artifact must be 'app'"
    }
    SchemaPrimitives.requireNonBlankString(
        SchemaPrimitives.getPath(pkg, "zerobias.dataloader-version"), "$tag package.json zerobias.dataloader-version",
    )
    SchemaPrimitives.requireNonBlankString(pkg["version"], "$tag package.json version")

    val index = SchemaPrimitives.parseYaml(dir.resolve("index.yml"))
    SchemaPrimitives.requireUuid(index["id"], "$tag index.yml id")
    SchemaPrimitives.requireNonBlankString(index["name"], "$tag index.yml name")
    SchemaPrimitives.requireNonBlankString(index["description"], "$tag index.yml description")

    val orgId = SchemaPrimitives.getPath(pkg, "zerobias.orgId")
    val visibility = SchemaPrimitives.getPath(pkg, "zerobias.visibility")
    if (orgId != null) {
        SchemaPrimitives.requireUuid(orgId, "$tag package.json zerobias.orgId")
        val readByPublish = Regex(""""zerobias"\s*:\s*\{[^}]*?"orgId"\s*:\s*"([^"]+)"""")
            .find(dir.resolve("package.json").readText())?.groupValues?.get(1)
        require(readByPublish == orgId) {
            "$tag package.json: put zerobias.orgId at the top of the zerobias section, before `nav` and any other " +
                "nested value. `zbb publishOrg` does not find it after one."
        }
    }
    if (visibility != null) {
        SchemaPrimitives.requireEnum(visibility, "$tag package.json zerobias.visibility", setOf("public", "private", "gated"))
        require((visibility == "public") == (orgId == null)) {
            "$tag package.json zerobias.visibility '$visibility' ${if (orgId == null) "needs a zerobias.orgId: only an org's app is private or gated" else "cannot go with a zerobias.orgId: an org's app is private or gated"}"
        }
    }
}

extra["contentValidator"] = { proj: org.gradle.api.Project -> validateApp(proj) }

/** The apps of this repo that are platform app packages, by folder: those two levels down with an index.yml. */
fun appPackageDirs(): List<File> =
    (rootDir.resolve("package").listFiles { dir -> dir.isDirectory } ?: emptyArray())
        .flatMap { org -> (org.listFiles { dir -> dir.isDirectory } ?: emptyArray()).toList() }
        .filter { it.resolve("index.yml").isFile && it.resolve("package.json").isFile }
        .sortedBy { it.path }

/**
 * Fails when two apps share an index.yml id, a nav key or a URL path. Each is one namespace for every org's apps,
 * and the dataloader sees one app at a time, so a clash would only show when the second app is loaded or deployed.
 */
val validateUniqueApps by tasks.registering {
    group = "verification"
    description = "Fail if two apps share an index.yml id, a nav key or a URL path"

    inputs.files(appPackageDirs().flatMap { listOf(it.resolve("index.yml"), it.resolve("package.json")) })

    doLast {
        val claims = mapOf(
            "index.yml id" to mutableMapOf<String, MutableList<String>>(),
            "nav key" to mutableMapOf(),
            "URL path" to mutableMapOf(),
        )
        for (dir in appPackageDirs()) {
            val rel = dir.relativeTo(rootDir).path
            val pkg = SchemaPrimitives.parseJson(dir.resolve("package.json"))
            val id = (SchemaPrimitives.parseYaml(dir.resolve("index.yml"))["id"] as? String)?.lowercase()
            val key = SchemaPrimitives.getPath(pkg, "zerobias.nav.key") as? String
            val urlPath = (SchemaPrimitives.getPath(pkg, "zerobias.nav.baseHref") as? String)
                ?.split('/')?.filter { it.isNotBlank() }?.joinToString("/")?.takeIf { it.isNotEmpty() } ?: dir.name
            listOf("index.yml id" to id, "nav key" to key, "URL path" to urlPath).forEach { (what, value) ->
                if (value != null) claims.getValue(what).getOrPut(value) { mutableListOf() }.add(rel)
            }
        }
        val clashes = claims.flatMap { (what, byValue) ->
            byValue.filterValues { it.size > 1 }.map { (value, dirs) -> "  $what '$value': ${dirs.joinToString(", ")}" }
        }
        if (clashes.isNotEmpty()) {
            throw GradleException("[validateUniqueApps] apps must not share these:\n${clashes.joinToString("\n")}")
        }
        logger.lifecycle("[validateUniqueApps] ${appPackageDirs().size} app package(s), each with its own id, nav key and URL path")
    }
}

/** The package.json keys the platform package keeps. Everything else is the app's own build and tooling. */
val platformPackageKeys = listOf(
    "name", "version", "description", "keywords", "author", "license", "homepage", "bugs", "repository", "publishConfig", "zerobias",
)

/**
 * The app's `.npmrc` for the folder the gate loads from: its registries and token, with peer dependencies installed.
 *
 * The gate runs the dataloader with `npx` from that folder, so npm installs the loader under the folder's config. An
 * app's own `.npmrc` sets `legacy-peer-deps=true` for its framework, and a loader installed that way lacks the peer
 * dependencies it needs and fails to start. npx keeps what it installed, so every later gate on the machine would
 * fail the same way. Setting it to false here also overrides a `legacy-peer-deps=true` in the user's own config.
 */
fun loaderNpmrc(appNpmrc: File): String {
    val kept = appNpmrc.readLines()
        .map { it.trim() }
        .filter { it.isNotEmpty() && !it.startsWith("#") && !it.startsWith(";") }
        .filter { it.substringBefore('=').trim() != "legacy-peer-deps" }
    return (kept + "legacy-peer-deps=false").joinToString("\n", postfix = "\n")
}

/**
 * Writes the platform package of the app in [appDir] to [into], replacing what was there: the part of the app's
 * folder the dataloader loads, which is also what is published.
 *
 * - `package.json` with only [platformPackageKeys], so without the app's dependencies, scripts or `private`. A load
 *   installs a package's dependencies, and an app's are its framework's.
 * - `index.yml`, `nav/`, `metadata/` and the files `zerobias.catalog-files` names (the tile icons).
 * - `README.md` and `CHANGELOG.md`, which the catalog shows.
 * - `.npmrc`, which npm never packs: the app's own when the folder is [forPublish], as `npm publish` reads its
 *   registry and token there, and [loaderNpmrc] when it is the folder the gate loads from.
 */
fun stagePlatformPackage(appDir: File, into: File, forPublish: Boolean) {
    into.deleteRecursively()
    into.mkdirs()

    val pkg = SchemaPrimitives.parseJson(appDir.resolve("package.json"))
    val kept = platformPackageKeys.filter { pkg.containsKey(it) }.associateWith { pkg[it] }
    into.resolve("package.json").writeText(ObjectMapper().writerWithDefaultPrettyPrinter().writeValueAsString(kept) + "\n")

    @Suppress("UNCHECKED_CAST")
    val catalogFiles = (SchemaPrimitives.getPath(pkg, "zerobias.catalog-files") as? List<String>).orEmpty()
    copy {
        from(appDir) {
            include("index.yml", "nav/**", "metadata/**", "README.md", "CHANGELOG.md")
            include(catalogFiles)
        }
        into(into)
    }

    val npmrc = appDir.resolve(".npmrc")
    into.resolve(".npmrc").writeText(if (forPublish) npmrc.readText() else loaderNpmrc(npmrc))
}

/**
 * Fits the app [app] into zb.content's lifecycle.
 *
 * - **The gate stamp** covers the app's source and its platform package (package.json is hashed without its version).
 * - **The app itself:** `npm ci` from its lockfile, as its deploy installs it, where zb.content's own install is for
 *   content packages with one dependency and no lock. Then the app's `gen:nav:check`, `lint`, `build` and `test`
 *   scripts in validate, lint, compile and testUnit, each skipped when the app has no such script.
 * - **The platform package** ([stagePlatformPackage]): the gate's dataloader check loads it instead of the app's
 *   folder with its node_modules, and publish ships it, staged again once package.json has the version being
 *   published. It has no dependencies, so it ships no lockfile.
 *
 * A publish with a valid gate stamp skips the gate (zb.base disables it). The app's install, build and tests are
 * then skipped too: what is published is the platform package, not the app's build.
 */
fun configureApp(app: Project) {
    val scripts = (SchemaPrimitives.parseJson(app.file("package.json"))["scripts"] as? Map<*, *>).orEmpty()

    app.extra["sourceFiles"] = listOf(
        "package.json", "index.yml", "angular.json", "tsconfig.json", "tsconfig.app.json", "tsconfig.spec.json",
        "next.config.js", "next.config.mjs", "next.config.ts", "eslint.config.mjs", "vitest.config.ts",
    )
    app.extra["sourceDirs"] = listOf("src", "public", "nav", "metadata", "scripts")

    app.afterEvaluate {
        val gateRuns = { tasks.getByName("gate").enabled }

        tasks.named<NpmTask>("npmInstallContent") {
            description = "Install the app's dependencies from its lockfile (npm ci)"
            npmCommand.set(listOf("ci"))
            args.set(emptyList())
            inputs.file("package-lock.json")
            onlyIf { gateRuns() }
        }

        /** Runs one of the app's npm scripts after the install, or nothing when the app has no such script. */
        fun npmScript(taskName: String, script: String, what: String, configure: Exec.() -> Unit = {}) =
            tasks.register<Exec>(taskName) {
                group = "app"
                description = "$what (npm run $script)"
                dependsOn("npmInstallContent")
                onlyIf { scripts.containsKey(script) && gateRuns() }
                workingDir = app.projectDir
                commandLine("npm", "run", script)
                environment("CI", "true")
                configure()
            }

        val checkNav = npmScript("checkNav", "gen:nav:check", "Check that nav/ is what the app's nav config generates")
        val lintApp = npmScript("lintApp", "lint", "Lint the app")
        val buildApp = npmScript("buildApp", "build", "Build the app's static bundle into dist/") {
            inputs.files(fileTree(app.projectDir) {
                include("src/**", "public/**", "package.json", "package-lock.json", "angular.json", "tsconfig*.json", "next.config.*")
            })
            outputs.dir(app.layout.projectDirectory.dir("dist"))
        }
        val testApp = npmScript("testApp", "test", "Run the app's unit tests")

        val i18nFile = app.file("src/i18n/en.json")
        val i18nBin = app.file("node_modules/.bin/zb-i18n")
        val checkI18n = tasks.register<Exec>("checkI18n") {
            group = "app"
            description = "Check that src/i18n/en.json has the keys of the ZeroBias library components the app uses (npx zb-i18n check)"
            dependsOn("npmInstallContent")
            onlyIf { i18nFile.exists() && gateRuns() }
            workingDir = app.projectDir
            commandLine("npx", "--no-install", "zb-i18n", "check")
            environment("CI", "true")
            doFirst {
                if (!i18nBin.exists()) throw GradleException(
                    "${app.path}: src/i18n/en.json is there but zb-i18n is not installed. Upgrade " +
                        "@zerobias-org/ngx-library to a version that ships zb-i18n, then run `npx zb-i18n check`."
                )
            }
        }

        tasks.named("validateContent") { dependsOn(rootProject.tasks.named("validateUniqueApps")) }
        tasks.named("validate") { dependsOn(checkNav, checkI18n) }
        tasks.named("lint") { dependsOn(lintApp) }
        tasks.named("compile") { dependsOn(buildApp) }
        tasks.named("testUnit") { dependsOn(testApp) }

        val platformPackage = app.layout.buildDirectory.dir("platform-package")
        val stagePlatformPackage = tasks.register("stagePlatformPackage") {
            group = "app"
            description = "Stage the platform package: what the dataloader loads of the app, and what is published"
            inputs.files(fileTree(app.projectDir) {
                include("package.json", "index.yml", "nav/**", "metadata/**", "public/**", "README.md", "CHANGELOG.md", ".npmrc")
            })
            outputs.dir(platformPackage)
            doLast { stagePlatformPackage(app.projectDir, platformPackage.get().asFile, forPublish = false) }
        }
        tasks.named<NeonDataloaderTask>("dataloaderExec") {
            dependsOn(stagePlatformPackage)
            packageDir.set(platformPackage)
        }

        val publishPackage = app.layout.buildDirectory.dir("publish-package")
        tasks.named<NpmTask>("publishNpmExec") {
            workingDir.set(publishPackage.get().asFile)
            doFirst { stagePlatformPackage(app.projectDir, publishPackage.get().asFile, forPublish = true) }
        }
        listOf("stageShrinkwrapForPublish", "cleanupShrinkwrapAfterPublish").forEach { name ->
            tasks.named(name) { enabled = false }
        }
    }
}

subprojects {
    pluginManager.withPlugin("zb.content") { configureApp(this@subprojects) }
}

val projectPaths by tasks.registering {
    group = "info"
    description = "Output project-to-directory mappings for tooling (used by zbb CLI)"
    doLast {
        subprojects.filter { it.buildFile.exists() }.forEach { p ->
            println("${p.path}=${p.projectDir.relativeTo(rootDir)}")
        }
    }
}

val changedModules by tasks.registering {
    group = "info"
    description = "List apps changed since last version tag"
    doLast {
        val lastTag = try {
            providers.exec { commandLine("git", "describe", "--tags", "--abbrev=0") }
                .standardOutput.asText.get().trim()
        } catch (e: Exception) {
            logger.warn("No version tags found -- listing all apps as changed")
            null
        }

        val diffArgs = if (lastTag != null) listOf("git", "diff", "--name-only", lastTag, "HEAD")
                       else listOf("git", "ls-files")

        val result = providers.exec { commandLine(diffArgs) }.standardOutput.asText.get()

        // package/<org>/<app>/...: an app is the first three segments, when it is a Gradle project.
        result.lines()
            .filter { it.startsWith("package/") }
            .map { it.split('/').take(3) }
            .filter { it.size == 3 && rootDir.resolve(it.joinToString("/")).resolve("build.gradle.kts").isFile }
            .map { it.drop(1).joinToString("/") }
            .distinct()
            .forEach { println(it) }
    }
}
