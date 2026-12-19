"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validate = validate;
const zod_1 = require("zod");
const errors_1 = require("../utils/errors");
function validate(schema) {
    return async (req, _res, next) => {
        try {
            if (schema.params) {
                req.params = (await schema.params.parseAsync(req.params));
            }
            if (schema.query) {
                req.query = (await schema.query.parseAsync(req.query));
            }
            if (schema.body) {
                req.body = await schema.body.parseAsync(req.body);
            }
            next();
        }
        catch (err) {
            if (err instanceof zod_1.ZodError) {
                return next(new errors_1.BadRequestError('Validation failed', err.flatten()));
            }
            next(err);
        }
    };
}
//# sourceMappingURL=validate.middleware.js.map