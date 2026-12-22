import Tag, { TagLike } from './Tag';
import TagFactory from './TagFactory';
import Author from './Tags/Author';
import Factory from './Tags/Factory/Factory';
import FqsenResolver from '../FqsenResolver';
import TypeContext from '../Types/Context';
import InvalidTag from './Tags/InvalidTag';
import Generic from './Tags/Generic';
import LinkTag from './Tags/Link';
import { InvalidArgumentException } from '../TypeResolver';
import instanceofInterface from '../../../utils/instanceofInterface';

// https://github.com/phpDocumentor/ReflectionDocBlock/blob/master/src/DocBlock/StandardTagFactory.php

export default class StandardTagFactory implements TagFactory {
    /** PCRE regular expression matching a tag name. */
    public static readonly REGEX_TAGNAME = '[\\w\\-_\\\\:]+';

    /** A object representing a mapping of tag names to Tag Handler Classes */
    private tagHandlerMappings: Record<string, TagLike | Factory> = {
        /* eslint-disable @stylistic/lines-around-comment, @stylistic/multiline-comment-style */
        author: Author,
        // 'covers': Covers,
        // 'deprecated': Deprecated,
        // 'example': Example,
        link: LinkTag,
        // 'method': Method,
        // 'param': Param,
        // 'property-:d' => PropertyRead,
        // 'property': Property,
        // 'property-:te' => PropertyWrite,
        // 'return': Return_,
        // 'see': SeeTag,
        // 'since': Since,
        // 'source': Source,
        // 'throw': Throws,
        // 'throws': Throws,
        // 'uses': Uses,
        // 'var': Var_,
        // 'version': Version,
        /* eslint-enable @stylistic/lines-around-comment, @stylistic/multiline-comment-style */
    };

    /** A object representing a mapping of annotation names to Tag Handler Classes */
    private annotationMappings: Record<string, TagLike> = {};

    /**
     * FQSEN resolver ported from phpDocumentor's StandardTagFactory.
     *
     * In the PHP original, this resolves annotation tag names to FQCNs using
     * namespace context (use-statement aliases + namespace declaration). For
     * AutoIt, ContextFactory is not implemented yet, so Context is always
     * empty and alias/namespace resolution is a no-op (the root cause of the
     * original FIXME).
     *
     * This same instance is shared with TypeResolver, where it actively
     * resolves type references in @param/@return tags.
     *
     * The resolve() call in findHandlerClassName() is only reached when
     * isAnnotation() returns true — which it never does (matching the PHP
     * original). Retained for future annotation support.
     */
    private fqsenResolver: FqsenResolver;

    /**
     * An array representing a simple Service Locator where we can store parameters and services that can be inserted into the Factory Methods of Tag Handlers.
     */
    private serviceLocator: unknown[] = [];

    public constructor(
        fqsenResolver: FqsenResolver,
        tagHandlers: Record<string, TagLike> | null = null,
    ) {
        this.fqsenResolver = fqsenResolver;

        if (tagHandlers !== null) {
            this.tagHandlerMappings = tagHandlers;
        }

        this.addService(
            fqsenResolver as unknown as { name: string },
            FqsenResolver.name,
        );
    }

    public create(tagLine: string, context: TypeContext | null = null): Tag {
        context ??= new TypeContext('');

        const [
            tagName,
            tagBody,
        ] = this.extractTagParts(tagLine);

        return this.createTag(tagBody.trim(), tagName, context);
    }

    public addParameter(name: string, value: unknown): void {
        this.serviceLocator[name] = value;
    }

    public addService(
        service: object,
        alias: string | null = null,
    ): void {
        this.serviceLocator[alias ?? service.constructor.name] = service;
    }

    public registerTagHandler(
        tagName: string,
        handler: Factory | TagLike,
    ): void {
        if (tagName.includes('\\') && !tagName.startsWith('\\')) {
            throw new InvalidArgumentException('A namespaced tag must have a leading backslash as it must be fully qualified');
        }

        if (instanceofInterface(handler, 'Factory')) {
            this.tagHandlerMappings[tagName] = handler;

            return;
        }

        this.tagHandlerMappings[tagName] = handler;
    }

    private extractTagParts(tagLine: string): [string, string, string] {
        // AutoIt prose often starts a line with a macro, like "@error, ...": when the strict split fails, split at the first whitespace, so the line becomes an invalid tag instead of failing the docblock
        const matches = new RegExp(`^@(${StandardTagFactory.REGEX_TAGNAME})((?:[\\s\\(\\{])\\s*([^\\s].*)|$)`, 'us').exec(tagLine) ??
            /^@(\S*)(\s*(.*))$/us.exec(tagLine);

        if (matches === null) {
            throw new Error(`The tag "${tagLine}" does not seem to be wellformed, please check it for errors`);
        }

        if (matches.length < 3) {
            matches.push('');
        }

        return matches.slice(1) as [string, string, string];
    }

    private createTag(body: string, name: string, context: TypeContext): Tag {
        const handlerClassName = this.findHandlerClassName(name, context);

        try {
            const tag = handlerClassName === Generic
                ? (handlerClassName as typeof Generic).create(body, name)
                : handlerClassName.create(body);

            return tag ?? InvalidTag.create(body, name);
        } catch (e) {
            if (e instanceof Error) {
                return InvalidTag.create(body, name).withError(e);
            }

            throw e;
        }
    }

    private findHandlerClassName(
        tagName: string,
        context: TypeContext,
    ): TagLike | Factory {
        let handlerClassName: TagLike | Factory = Generic;

        if (tagName in this.tagHandlerMappings) {
            // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
            handlerClassName = this.tagHandlerMappings[tagName]!;
        } else if (this.isAnnotation(tagName)) {
            tagName = this.fqsenResolver.resolve(tagName, context).toString();

            if (tagName in this.annotationMappings) {
                // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
                handlerClassName = this.annotationMappings[tagName]!;
            }
        }

        return handlerClassName;
    }

    /**
     * @todo this method should be populated once we implement Annotation notation support.
     */
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    private isAnnotation(tegContext: string): boolean {
        /*
         * 1. Contains a namespace separator
         * 2. Contains parenthesis
         * 3. Is present in a list of known annotations (make the algorithm smart by first checking is the last part
         *    of the annotation class name matches the found tag name
         */

        return false;
    }
}
