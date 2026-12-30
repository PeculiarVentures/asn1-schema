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

const asn1Types = asn1js as unknown as Partial<Record<string, typeof asn1js.BaseBlock>>;

export class AsnSchemaStorage {
  protected items = new WeakMap<object, IAsnSchema>();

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
    const schema = this.items.get(target) || this.createDefault(target);

    const asn1Value = [];
    for (const key in schema.items) {
      const item = schema.items[key];
      const name = useNames ? key : "";
      const hasContext = item.context !== null && item.context !== undefined;
      const implicit = hasContext && !!item.implicit;
      const optional = !!item.optional || item.defaultValue !== undefined;
      let asn1Item: asn1js.AsnSchemaType;
      if (typeof item.type === "number") {
        // type is AsnPropType Enum
        const Asn1TypeName = AsnPropTypes[item.type];
        const Asn1Type = asn1Types[Asn1TypeName];
        if (!Asn1Type) {
          throw new Error(`Cannot get ASN1 class by name '${Asn1TypeName}'`);
        }
        asn1Item = new Asn1Type({ name });
      } else if (isConvertible(item.type)) {
        const instance: IAsnConvertible = new item.type();
        asn1Item = instance.toSchema(name);
      } else if (!item.optional && item.defaultValue !== undefined && !hasContext && !item.repeated) {
        // Match the outer tag here. The parser validates the selected value.
        const itemSchema = this.get(item.type);
        const Block = itemSchema.type === AsnTypeTypes.Sequence ? asn1js.Sequence : itemSchema.type === AsnTypeTypes.Set ? asn1js.Set : asn1js.Any;
        const matchers = itemSchema.type === AsnTypeTypes.Choice && schema.type !== AsnTypeTypes.Choice ? this.getChoiceMatchers(itemSchema, name) : undefined;
        asn1Item = matchers ? new asn1js.Choice({ value: matchers }) : new Block({ name });
      } else if (item.optional || implicit) {
        // For OPTIONAL and CONSTRUCTED properties we need to validate schema
        //
        // `UserNotice` has two OPTIONAL properties, without correct schema validation it
        // assigns `explicitText` to `noticeRef`
        const itemSchema = this.get(item.type); // throws if the type has no schema
        // The fields of an IMPLICIT structure are embedded in the tagged block, so its schema is always needed
        const embedded = implicit && !item.repeated;
        if (!embedded && (!item.optional || itemSchema.type === AsnTypeTypes.Choice)) {
          // ASN1.js doesn't assign CHOICE to named property
          // Use ANY block to fix it
          asn1Item = new asn1js.Any({ name });
        } else {
          // Without names: `compareSchema` would assign the nested fields to the fields of `target`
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

  public set(target: object, schema: IAsnSchema): this {
    this.items.set(target, schema);
    return this;
  }

  private getChoiceMatchers(schema: IAsnSchema, name: string, ancestors: IAsnSchema[] = []): asn1js.BaseBlock[] | undefined {
    if (ancestors.includes(schema)) {
      return;
    }
    const matchers: asn1js.BaseBlock[] = [];
    for (const { type, context, repeated } of Object.values(schema.items)) {
      let block: asn1js.BaseBlock | undefined;
      if (context !== null && context !== undefined) {
        block = new asn1js.Primitive({ idBlock: { tagClass: 3, tagNumber: context } });
      } else if (repeated) {
        block = repeated === "set" ? new asn1js.Set() : new asn1js.Sequence();
      } else if (typeof type === "number") {
        const Block = asn1Types[AsnPropTypes[type]];
        block = Block && new Block();
      } else if (isConvertible(type)) {
        try {
          block = new type().toSchema("");
        } catch {
          return; // The converter cannot provide a tag from its default instance.
        }
      } else {
        const nested = this.items.get(type);
        if (nested?.type === AsnTypeTypes.Choice) {
          const alternatives = this.getChoiceMatchers(nested, name, [...ancestors, schema]);
          if (!alternatives) {
            return;
          }
          matchers.push(...alternatives);
          continue;
        }
        block = nested?.type === AsnTypeTypes.Sequence ? new asn1js.Sequence() : nested?.type === AsnTypeTypes.Set ? new asn1js.Set() : undefined;
      }

      const id = block?.idBlock;
      if (!id || id.isHexOnly || id.tagClass < 1 || id.tagClass > 4 || !Number.isSafeInteger(id.tagNumber) || id.tagNumber < 0) {
        return; // An unknown tag (including ANY) makes the whole CHOICE open-ended.
      }
      // compareSchema captures the alternative's name and checks the constructed bit.
      const idBlock = { tagClass: id.tagClass, tagNumber: id.tagNumber };
      matchers.push(new asn1js.Primitive({ name, idBlock }), new asn1js.Constructed({ name, idBlock }));
    }
    return matchers;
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
