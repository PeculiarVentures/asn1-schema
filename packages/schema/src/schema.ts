import * as asn1js from "asn1js";
import type { AsnRepeatType } from "./decorators";
import { AsnPropTypes, AsnTypeTypes } from "./enums";
import type { IAsnConverter, IEmptyConstructor, IAsnConvertible } from "./types";
import { isConvertible } from "./helper";

export interface IAsnSchemaItem {
  type: AsnPropTypes | IEmptyConstructor;
  optional?: boolean;
  defaultValue?: unknown;
  context?: number;
  implicit?: boolean;
  converter?: IAsnConverter;
  repeated?: AsnRepeatType;
  raw?: boolean;
}

export interface IAsnSchema {
  type: AsnTypeTypes;
  itemType: AsnPropTypes | IEmptyConstructor;
  items: Record<string, IAsnSchemaItem>;
  schema?: AsnSchemaType;
}

export type AsnSchemaType = asn1js.Sequence | asn1js.Set | asn1js.Choice;

interface RecursionVertex {
  index: number;
  lowLink: number;
  recursive?: boolean;
}

interface RecursionFrame {
  vertex: RecursionVertex;
  items: IAsnSchemaItem[];
  next: number;
  selfLoop: boolean;
}

type RecursionAnalysis = Map<IEmptyConstructor, RecursionVertex>;

export class AsnSchemaStorage {
  protected items = new WeakMap<object, IAsnSchema>();

  /** Results of `isRecursive`, passed by `create` to its nested call */
  private nestedVertices?: RecursionAnalysis;

  public has(target: object): boolean {
    return this.items.has(target);
  }

  public get(target: IEmptyConstructor, checkSchema: true): IAsnSchema & Required<Pick<IAsnSchema, "schema">>;
  public get(target: IEmptyConstructor, checkSchema?: false): IAsnSchema;
  public get(target: IEmptyConstructor, checkSchema = false): IAsnSchema {
    const schema = this.items.get(target);
    if (!schema) {
      throw new Error(`Cannot get schema for '${target.prototype.constructor.name}' target`);
    }
    if (checkSchema && !schema.schema) {
      throw new Error(`Schema '${target.prototype.constructor.name}' doesn't contain ASN.1 schema. Call 'AsnSchemaStorage.cache'.`);
    }
    return schema;
  }

  public cache(target: IEmptyConstructor): void {
    const schema = this.get(target);
    if (!schema.schema) {
      schema.schema = this.create(target, true);
    }
  }

  public createDefault(target: object): IAsnSchema {
    // Initialize default ASN1 schema
    const schema = {
      type: AsnTypeTypes.Sequence,
      items: {},
    } as IAsnSchema;

    // Get and assign schema from parent
    const parentSchema = this.findParentSchema(target);
    if (parentSchema) {
      Object.assign(schema, parentSchema);
      schema.items = Object.assign({}, schema.items, parentSchema.items);
    }

    return schema;
  }

  public create(target: object, useNames: boolean): AsnSchemaType {
    // Taken at once, so that any other call starts a new analysis. Schemas can change between two builds.
    const vertices: RecursionAnalysis = this.nestedVertices ?? new Map();
    this.nestedVertices = undefined;
    const schema = this.items.get(target) || this.createDefault(target);

    const asn1Value = [];
    for (const key in schema.items) {
      const item = schema.items[key];
      const name = useNames ? key : "";
      const hasContext = item.context !== null && item.context !== undefined;
      const implicit = hasContext && !!item.implicit;
      const optional = !!item.optional || item.defaultValue !== undefined;
      let asn1Item: asn1js.AsnSchemaType;
      // The parser validates the content of an untagged DEFAULT class
      const isUntaggedDefault = !item.optional && item.defaultValue !== undefined && !hasContext && !item.repeated;
      // An ANY block would also match the alternatives declared after an untagged class
      const isUntaggedAlternative = schema.type === AsnTypeTypes.Choice && !hasContext && !item.repeated;
      if (typeof item.type === "number" || isConvertible(item.type) || isUntaggedDefault || isUntaggedAlternative) {
        asn1Item = this.createByTag(item.type, name, new Set([target]));
      } else if (item.optional || implicit) {
        // For OPTIONAL and CONSTRUCTED properties we need to validate schema
        //
        // `UserNotice` has two OPTIONAL properties, without correct schema validation it
        // assigns `explicitText` to `noticeRef`
        const itemSchema = this.get(item.type); // throws if the type has no schema
        // The fields of an IMPLICIT structure are embedded in the tagged block, so its schema is always needed
        const embedded = implicit && !item.repeated;
        if (!embedded && item.optional && itemSchema.type === AsnTypeTypes.Choice) {
          // An ANY block would take the next field when the CHOICE is absent
          // The name of a repeated field is set on its container, not on its items
          asn1Item = this.createByTag(item.type, item.repeated ? "" : name);
        } else if (!embedded && !item.optional) {
          asn1Item = new asn1js.Any({ name });
        } else if (hasContext && itemSchema.type !== AsnTypeTypes.Choice && this.isRecursive(item.type, itemSchema, vertices)) {
          // The context tag identifies the field, and the parser validates its content with the schema of the type
          asn1Item = this.createByTag(item.type, name);
        } else {
          // Without names: `compareSchema` would assign the nested fields to the fields of `target`
          this.nestedVertices = vertices;
          asn1Item = this.create(item.type, false);
          asn1Item.name = name;
        }
      } else {
        // type is class with schema
        // asn1Item = createAsn1Schema(item.type, schema.type === Asn1TypeType.Choice ? true : false);
        asn1Item = new asn1js.Any({ name });
        // asn1Item.name = name;
      }
      if (item.repeated) {
        asn1Item.name = ""; // erase name for repeated items
        const Container = item.repeated === "set" ? asn1js.Set : asn1js.Sequence;
        // Name the container, not `Repeated`: compareSchema doesn't assign a named `Repeated` when there are no items
        asn1Item = new Container({
          name,
          value: [
            new asn1js.Repeated({
              value: asn1Item,
            }),
          ],
        });
      }
      if (hasContext) {
        // CONTEXT-SPECIFIC
        if (implicit) {
          // IMPLICIT
          if (typeof item.type === "number" || isConvertible(item.type)) {
            const Container = item.repeated ? asn1js.Constructed : asn1js.Primitive;
            asn1Value.push(
              new Container({
                name,
                optional,
                idBlock: {
                  tagClass: 3,
                  tagNumber: item.context,
                },
              }),
            );
          } else {
            const value = "valueBlock" in asn1Item ? (asn1Item as asn1js.Sequence).valueBlock.value : (asn1Item as any).value;
            asn1Value.push(
              new asn1js.Constructed({
                name,
                optional,
                idBlock: {
                  tagClass: 3,
                  tagNumber: item.context,
                },

                value: value as any,
              }),
            );
          }
        } else {
          // EXPLICIT
          asn1Value.push(
            new asn1js.Constructed({
              optional,
              idBlock: {
                tagClass: 3,
                tagNumber: item.context,
              },
              value: [asn1Item],
            }),
          );
        }
      } else {
        // UNIVERSAL
        asn1Item.optional = optional;
        asn1Value.push(asn1Item);
      }
    }

    switch (schema.type) {
      case AsnTypeTypes.Sequence:
        return new asn1js.Sequence({
          value: asn1Value,
          name: "",
        });
      case AsnTypeTypes.Set:
        return new asn1js.Set({
          value: asn1Value,
          name: "",
        });
      case AsnTypeTypes.Choice:
        return new asn1js.Choice({
          value: asn1Value as asn1js.BaseBlock[],
          name: "",
        });
      default:
        throw new Error("Unsupported ASN1 type in use");
    }
  }

  /**
   * Checks whether `create` would have to include the schema of a SEQUENCE or SET type in itself.
   * Uses Tarjan's algorithm, so one build looks into each type once.
   */
  private isRecursive(type: IEmptyConstructor, schema: IAsnSchema, vertices: RecursionAnalysis): boolean {
    const known = vertices.get(type);
    if (known) {
      return known.recursive!;
    }

    const frames: RecursionFrame[] = [];
    const active: RecursionVertex[] = [];
    function visit(type: IEmptyConstructor, schema: IAsnSchema): RecursionVertex {
      const vertex = { index: vertices.size, lowLink: vertices.size };
      vertices.set(type, vertex);
      active.push(vertex);
      frames.push({ vertex, items: Object.values(schema.items), next: 0, selfLoop: false });
      return vertex;
    }

    const root = visit(type, schema);
    // Keep the next item in each frame so a deep graph needs no recursive calls.
    while (frames.length) {
      const frame = frames[frames.length - 1];
      const { vertex } = frame;
      if (frame.next === frame.items.length) {
        if (vertex.lowLink === vertex.index) {
          // Pop only this component. A path into a cycle does not make its source recursive.
          const recursive = frame.selfLoop || active[active.length - 1] !== vertex;
          let member: RecursionVertex;
          do {
            member = active.pop()!;
            member.recursive = recursive;
          } while (member !== vertex);
        }
        frames.pop();
        const parent = frames[frames.length - 1]?.vertex;
        if (parent) {
          parent.lowLink = Math.min(parent.lowLink, vertex.lowLink);
        }
        continue;
      }

      const item = frame.items[frame.next++];
      if (typeof item.type === "number" || isConvertible(item.type)) {
        continue;
      }
      const isEmbedded = item.context !== null && item.context !== undefined && !!item.implicit && !item.repeated;
      if (!isEmbedded && !item.optional) {
        continue; // matched as ANY
      }
      if (!this.has(item.type)) {
        continue; // `create` reports a type without a schema if it has to expand the field
      }
      const child = vertices.get(item.type);
      if (!child) {
        const childSchema = this.get(item.type);
        if (childSchema.type !== AsnTypeTypes.Choice) {
          visit(item.type, childSchema);
        }
      } else if (child.recursive === undefined) {
        // Finished components cannot change this component's low link.
        vertex.lowLink = Math.min(vertex.lowLink, child.index);
        frame.selfLoop ||= child === vertex;
      }
    }
    return root.recursive!;
  }

  /**
   * Creates a schema which matches the outer tag of the type only
   *
   * The parser validates the selected value. Expanding the fields here would overflow the stack for recursive types.
   * @param type Type of the field or alternative
   * @param name Name of the field
   * @param visited CHOICE types already included, to stop on recursive types
   */
  private createByTag(type: AsnPropTypes | IEmptyConstructor, name: string, visited = new Set<object>()): asn1js.AsnSchemaType {
    if (typeof type === "number") {
      const Asn1TypeName = AsnPropTypes[type];
      const Asn1Type = (asn1js as unknown as Record<string, typeof asn1js.BaseBlock>)[Asn1TypeName];
      if (!Asn1Type) {
        throw new Error(`Cannot get ASN1 class by name '${Asn1TypeName}'`);
      }
      return new Asn1Type({ name });
    }
    if (isConvertible(type)) {
      const instance: IAsnConvertible = new type();
      return instance.toSchema(name);
    }

    const schema = this.get(type);

    if (schema.type === AsnTypeTypes.Sequence) {
      return new asn1js.Sequence({ name });
    }
    if (schema.type === AsnTypeTypes.Set) {
      return new asn1js.Set({ name });
    }

    // An empty CHOICE matches nothing: the alternatives of this type are already included elsewhere
    if (visited.has(type)) {
      return new asn1js.Choice({ value: [] });
    }
    visited.add(type);

    // Name each alternative, because ASN1.js doesn't assign CHOICE to named property
    const alternatives: asn1js.AsnSchemaType[] = [];
    for (const key in schema.items) {
      const item = schema.items[key];
      if (item.context !== null && item.context !== undefined) {
        const isPrimitive = !!item.implicit && !item.repeated && (typeof item.type === "number" || isConvertible(item.type));
        const Block = isPrimitive ? asn1js.Primitive : asn1js.Constructed;
        alternatives.push(new Block({ name, idBlock: { tagClass: 3, tagNumber: item.context } }));
      } else if (item.repeated) {
        const Container = item.repeated === "set" ? asn1js.Set : asn1js.Sequence;
        alternatives.push(new Container({ name }));
      } else {
        alternatives.push(this.createByTag(item.type, name, visited));
      }
    }
    return new asn1js.Choice({ value: alternatives as asn1js.BaseBlock[] });
  }

  public set(target: object, schema: IAsnSchema): this {
    this.items.set(target, schema);
    return this;
  }

  protected findParentSchema(target: object): IAsnSchema | null {
    const parent = Object.getPrototypeOf(target);
    if (parent) {
      const schema = this.items.get(parent);
      return schema || this.findParentSchema(parent);
    }
    return null;
  }
}
