# Changelog

All notable changes to "vscode-autoit", display name "AutoIt", will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- Rename is now refused while a file it would change has syntax errors, instead of producing corrupted edits
- Language features no longer stop working in a file that calls `Assign()`, `Call()`, `Eval()`, `Execute()` or `IsDeclared()` without arguments

## [1.11.0] - 2026-12-04

### Added

- CodeLens showing reference count for variable and function declarations
- Support for workspace-wide symbol rename

### Changed

- extension document selector was narrowed to specific schemes, before all matched

## [1.10.1] - 2026-11-15

### Changed

- Upgrade dependency: autoit3-pegjs to 5.0.0

### Fixed

- Hover, go-to-definition and find references now find `Global`-declared variables used inside functions

## [1.10.0] - 2026-10-15

### Added

- Native function Au3Doc descriptions now include links to the online documentation
- Completion suggestions now include functions and global variables from all indexed workspace files, even when not included. Such suggestions are ranked after included, local and native suggestions, appear only once an identifier has been typed, show the source file in the suggestion description, and accepting one inserts the required `#include` after the last top-level include statement. Controlled by the new `autoit3.workspaceCompletions` setting (enabled by default)
- Files associated with the `au3` language via the `files.associations` setting are now indexed and watched like `.au3` files

### Changed

- Function signatures with many parameters (e.g. the native `BitAND`, `Call` and `DllCall` emulations) are now truncated in hover text, completion suggestion details and signature help, showing the first and last parameters with an ellipsis placeholder for the middle ones
- Read failure error messages now show the file system path instead of the percent-encoded URI
- Repeated read failures for the same file are now reported only once within a 30 second window
- Startup indexing no longer reads and parses files that have already been loaded by include resolution, and include resolution now reuses the cached configuration
- Diagnostic updates produced while startup indexing is running are now emitted once indexing completes, instead of one update per loaded file

### Fixed

- File watching no longer attempts to read directories (e.g. the `node_modules` and `.git` folders), which were reported as files that failed to load, with the error text duplicated within the message
- File changes no longer load and parse non-AutoIt files; only `.au3` files, files associated with the `au3` language, and files already tracked by the dependency manager are picked up by the file watcher

## [1.9.0] - 2026-09-04

### Added

- Symbol discovery support for `Eval`, `Call` and `IsDeclared` expressions, enabling hover, go-to-definition, find references, and document highlight on string literal arguments
- Document symbols for functions now include declarations within the function scope as children
- Find All References support for variables and functions
- DocBlock comments now attached to `VariableDeclaration` and `EnumDeclaration` symbols for non-deferred declarations
- DocBlock comments now shown in completion suggestion detail text for variables
- Document highlight support for variables and functions
- Symbol discovery support for `Assign` expressions, enabling hover, go-to-definition, find references, and document highlight on string literal arguments, with scope resolution honoring the `Global`, `Local`, and `ExistFail` flags
- Symbol discovery support for `Execute` string literal arguments, with locations resolved against the enclosing document and syntax errors inside the string reported as diagnostics
- Syntax highlighting for code within `Execute` string literals, and for the symbol names within `Eval`, `Call`, `IsDeclared` and `Assign` string literals (variables for `Eval`, `IsDeclared` and `Assign`; function names for `Call`)
- New setting `autoit3.showAllDeclarations` to toggle between showing all matching declarations or only the closest match on go to definition
- Scope information (`local`/`global`) shown in hover text and completion suggestion detail for variables and parameters
- All AutoIt3 script files in workspace folders, the AutoIt3 installation include directory and user defined library directories are now loaded on startup
- Visual feedback during startup indexing: a status bar item showing the number of files being loaded and a native progress indicator

### Changed

- Incremental updates to the AST are now supported, reducing latency when working with big files
- Go to declaration now shows all matching declarations across scopes and included files, instead of only the closest match
- Include files are now read directly from disk instead of opened as text documents, improving resolution performance
- Include files that cannot be decoded are reported to the user via an error message, while resolution continues with the remaining include locations

### Fixed

- Completion suggestions in global scope no longer include global declarations that appear after the cursor position, while functions and globals remain available inside function bodies due to AutoIt hoisting
- Hover, go-to-definition, find references, and document highlight now work for expressions inside array dimensions of variable declarations
- Hover, go-to-definition, find references, and document highlight now work for expressions inside array dimensions of ReDim expressions
- Hover text for ReDim expressions no longer throws an error and now renders array dimensions correctly
- Includes are now re-checked when the `autoit3.installDir` or `autoit3.userDefinedLibraries` settings change (issue #75)
- File changes are now detected: created, changed and deleted files in workspace folders, the AutoIt3 installation include directory, and user defined library directories are now picked up or cleaned up via file watching (issue #76)

## [1.8.11] - 2026-07-08

### Changed

- Upgrade dependency: autoit3-pegjs to 4.1.5

### Fixed

- au3 TextMate grammar for include statements without a space between keyword and script string

## [1.8.10] - 2026-06-14

### Changed

- Upgrade dependency: autoit3-pegjs to 4.1.4

### Fixed

- Missing ternary operators matching in tmLanguage (issue #87)

## [1.8.9] - 2026-02-09

### Changed

- Upgrade dependency: autoit3-pegjs to 4.1.3

### Fixed

- Hover text for variables showed variable declarations having a set of square brackets at the end of the variable name, for normal declarations that in reality had none.
- Hover text for variables showed array dimensions at the end of the variable name wrong, when multiple dimensions was defined.
- Some AutoIt3 textmate scopes was missing `.au3` at the end

## [1.8.8] - 2026-02-07

### Changed

- textmate scope for `And`, `Or` and `Not` operators to still have `keyword.operator` scope, but additionally `logical` was added to the scope string, to allow custom styling (issue #85)
- textmate scope for built-in functions to be `support.function.au3`, to allow for visual distinction between built-in and user defined functions. (issue #85)
- Upgrade dependency: autoit3-pegjs to 4.1.2

## [1.8.7] - 2025-12-31

### Fixed

- Wrong summary on ControlGetFocus and ControlGetHandle
- Function signature helper will now work for lines that contains more than a single call expression
- Native function WinWaitClose was declared as duplicate WinWaitNotActive function
- Missing array index information was not shown for variable declarations in hover information.

## [1.8.6] - 2025-07-16

### Fixed

- Function signature help would break, when pressing "," between parameters

## [1.8.5] - 2025-06-18

### Fixed

- Legacy UDF documentation headers with an empty newline in their content would trigger catastrophic backtracking in a regular expression, causing the server to hang. ([report](https://www.autoitscript.com/forum/topic/209759-another-autoit-extension-for-visual-studio-code/page/3/#findComment-1543814))
- Legacy UDF documentation headers with an empty newline in their content would not capture text after newline, and therefore not be shown in tooltip box.

## [1.8.4] - 2025-06-09

### Fixed

- Text "undefined" would appear in macro hover text, if detail property was undefined.
- `ignoreInternalInIncludes` setting would also ignore declarations in current file
- When resolving included files, the same file could be loaded from disk multiple times (issue #73)
- Missing documentation text for completion suggestions on variable and function declarations (issue #63)
- Return value documentation for MapExists was Boolean. Testing revealed 0|1 (issue #79)
- Literal string value representation for things like hover, would try to escape backslash, resulting in being displayed with two backslashes (issue #78)

## [1.8.3] - 2025-04-22

### Fixed

- Resolving include URI's with non file scheme, resulted in looping and extreme CPU/IO usage

## [1.8.2] - 2025-02-15

### Fixed

- Linting warnings that prevented automatic deployment

## [1.8.1] - 2025-02-15

### Fixed

- Error caused by package install scripts, when generating types in autoit3-pegjs. THey are now pre-generated via NPM.

## [1.8.0] - 2025-02-15

### Added

- Au3 DocBlock `@link` tag support
- Syntax highlighting for au3 DocBlock and legacy UDF headers

### Changed

- changed number of parameters to 255 for all relevant built-in functions
- prepended syntax error text for related diagnostic messages (#59)

### Fixed

- Failure message with signature help for nested call expressions (#52)

## [1.7.0] - 2024-12-17

### Added

- Error diagnostic message for include statements that fail to resolve.
- AutoIt (extension reference) is now shown as the source to the right of diagnostic messages
- Setting for excluding internal declarations in included files from completion suggestions

### Fixed

- Peek/goto function declaration for build-in functions would fail
- All script diagnostics were handled by the same global debounce, resulting in some script diagnostics could be omitted
- Absolute path resolve for include statements

## [1.6.1] - 2024-10-24

### Changed

- Function snippet prefix word from `fun` to `func` [AutoIt-forum-post](https://www.autoitscript.com/forum/topic/209759-another-autoit-extension-for-visual-studio-code/?do=findComment&comment=1535803)
- Upgrade dependency: autoit3-pegjs

### Fixed

- Variable declarations in For loops was ignored (issue #50)
- Invalid document links was created on include statements that failed to resolve

## [1.6.0] - 2024-07-31

### Added

- Snippets for UDF comments and structures like function, loops

## [1.5.0] - 2024-03-31

### Added

- Null keyword added to completion suggestions.
- built-in function `Opt` information on hover, completion suggestion and function signature help.
- `$CmdLine` to completion suggestions
- `$CmdLineRaw` to completion suggestions

### Fixed

- Array dimension specification on constant variable declarations was not seen as valid by parser (issue #48).
- Volatile keyword on function declarations in parsing is no longer case-sensitive.

## [1.4.1] - 2024-03-05

### Fixed

- Variable declaration lookup would think the variable was within a function scope of a included script, if it was within the same number of lines as the function declaration (issue #43)
- Error message when hovering on a function declaration with no previous sibling elements.

## [1.4.0] - 2024-02-28

### Added

- Completion suggestions for PreProc options, like: `#cs` and `#NoTrayIcon` (issue #36).
- Added support for function DocBlock summary and description on hover, completion suggestions and function signature help (issue #41).
- Added support for function UDF header description and remarks on hover and completion suggestions (pull-request #42).
- Added status bar item, for showing current target for the AutoIt3 parser.
- Added color formatting to function hover, for the function signature text.

### Changed

- Improved information for built-in functions on hover, completion suggestions and function signature help (issue #21).

### Fixed

- Problems with variable declaration lookup within function.
- Lines with variables not being declared or modified was being parsed as a variable declaration instead of a normal variable identifier.
- AutoIt3 parser did not parse keyword combinations in regards to variable declarations correctly (`Global`, `Local`, `Dim`, `Const`, `Static`).
- Function signature help did not track parameter position based on text cursor position.
- Missing equals sign for hover information on variable, when showing declaration value.
- Hover information for Enums resulted in error messages.
- Hover information for variables using the `Default` or `Null` keywords resulted in error messages.
- leading `#` sign on text was ignored when showing completion suggestions.

## [1.3.0] - 2024-01-09

### Added

- Syntax highlight support for more au3 preproc expressions: #NoTrayIcon, #RequireAdmin, #OnAutoItStartRegister and #pragma

### Fixed

- Syntax highlight for hexadecimal numbers not working when using uppercase X. (issue #40)
- Syntax highlight for double, integer, hex and scientific notation literals, most notably, in regards to leading positive or negative value indicator.
- Missing link to Appendix of possible values in hover text for relevant macros: @KBLayout, @MUILang and @OSLang

### Changed

- Upgrade dependency: autoit3-pegjs

## [1.2.5] - 2023-03-27

### Fixed

- Fixed issue with function declaration lookup when using include statement(s) in script. (issue #35)

## [1.2.4] - 2023-03-24

### Fixed

- Fixed issue with declaration lookup not working as expected. (issue #24)

## [1.2.3] - 2023-03-01

### Fixed

- Fixed issue with standard library first includes not working when user-defined libraries are used in extension settings. (issue #27)

## [1.2.2] - 2023-02-24

### Fixed

- Fixed issue with suggestion from includes would stop working seemingly randomly (issue #22)
- Fixed issue where include statements would fail on new files not existing on disk with: Request textDocument/documentLink failed. (issue #8)

## [1.2.1] - 2023-02-11

### Changed

- Updated autoit3-pegjs to 1.1.0

### Fixed

- Fixed issue with resolving IncludeStatement document links for Standard library files (issue #19)
- Fixed include statement document link position broken if immediately followed by a single line comment (issue #16)
- Fixed issue where all built-in suggestions types were marked as functions
- Fixed issue with keywords not included in completion suggestions (issue #20)
- Fixed issue function and variables suggestions from included files not shown (issue #18)

## [1.2.0] - 2023-01-20

### Added

- Added hover support for the Exit keyword (issue #10)
- Added icon for AutoIt2 files

### Fixed

- Fixed issue with wrong hover information sometimes shown due to bad position check.
- Fixed issue with hover not working in ElseIf/Else-Statement
- Fixed missing hover information support for built-in function Opt (issue #13)
- Fixed incomplete text on some macro descriptions (issue #12)
- Fixed AST to string showing array access as property access instead (issue #14)
- Fixed issue with IncludeStatement document links using backslash fails to resolve on web and linux (issue #15)

## [1.1.1] - 2023-01-09

### Fixed

- Fixed issue with RedimExpression throwing an not implemented error
- Fixed issue where some parts of the au3 AST were not accessible, when iterating the tree.
- Fixed au3 hover support within functions (issue #7)
- Fixed issue caused by the au3 `Default` keyword
- Fixed issue where resolving uri from installDir setting did not work
- Fixed issues with au3 document links not using the script resolved IncludeStatements

## [1.1.0] - 2023-01-04

### Added

- Partial AutoIt3 IntelliSense

## [1.0.0] - 2021-10-24

### Added

- AutoIt3 syntax highlighting
- AutoIt2 syntax highlighting

[Unreleased]: https://github.com/genius257/vscode-autoit/compare/1.11.0...HEAD
[1.11.0]: https://github.com/genius257/vscode-autoit/compare/1.10.1...1.11.0
[1.10.1]: https://github.com/genius257/vscode-autoit/compare/1.10.0...1.10.1
[1.10.0]: https://github.com/genius257/vscode-autoit/compare/1.9.11...1.10.0
[1.9.0]: https://github.com/genius257/vscode-autoit/compare/1.8.11...1.9.0
[1.8.11]: https://github.com/genius257/vscode-autoit/compare/1.8.10...1.8.11
[1.8.10]: https://github.com/genius257/vscode-autoit/compare/1.8.9...1.8.10
[1.8.9]: https://github.com/genius257/vscode-autoit/compare/1.8.8...1.8.9
[1.8.8]: https://github.com/genius257/vscode-autoit/compare/1.8.7...1.8.8
[1.8.7]: https://github.com/genius257/vscode-autoit/compare/1.8.6...1.8.7
[1.8.6]: https://github.com/genius257/vscode-autoit/compare/1.8.5...1.8.6
[1.8.5]: https://github.com/genius257/vscode-autoit/compare/1.8.4...1.8.5
[1.8.4]: https://github.com/genius257/vscode-autoit/compare/1.8.3...1.8.4
[1.8.3]: https://github.com/genius257/vscode-autoit/compare/1.8.2...1.8.3
[1.8.2]: https://github.com/genius257/vscode-autoit/compare/1.8.1...1.8.2
[1.8.1]: https://github.com/genius257/vscode-autoit/compare/1.8.0...1.8.1
[1.8.0]: https://github.com/genius257/vscode-autoit/compare/1.7.0...1.8.0
[1.7.0]: https://github.com/genius257/vscode-autoit/compare/1.6.1...1.7.0
[1.6.1]: https://github.com/genius257/vscode-autoit/compare/1.6.0...1.6.1
[1.6.0]: https://github.com/genius257/vscode-autoit/compare/1.5.0...1.6.0
[1.5.0]: https://github.com/genius257/vscode-autoit/compare/1.4.1...1.5.0
[1.4.1]: https://github.com/genius257/vscode-autoit/compare/1.4.0...1.4.1
[1.4.0]: https://github.com/genius257/vscode-autoit/compare/1.3.0...1.4.0
[1.3.0]: https://github.com/genius257/vscode-autoit/compare/1.2.5...1.3.0
[1.2.5]: https://github.com/genius257/vscode-autoit/compare/1.2.4...1.2.5
[1.2.4]: https://github.com/genius257/vscode-autoit/compare/1.2.3...1.2.4
[1.2.3]: https://github.com/genius257/vscode-autoit/compare/1.2.2...1.2.3
[1.2.2]: https://github.com/genius257/vscode-autoit/compare/1.2.1...1.2.2
[1.2.1]: https://github.com/genius257/vscode-autoit/compare/1.2.0...1.2.1
[1.2.0]: https://github.com/genius257/vscode-autoit/compare/1.1.1...1.2.0
[1.1.1]: https://github.com/genius257/vscode-autoit/compare/1.1.0...1.1.1
[1.1.0]: https://github.com/genius257/vscode-autoit/compare/1.0.0...1.1.0
[1.0.0]: https://github.com/genius257/vscode-autoit/releases/tag/1.0.0
