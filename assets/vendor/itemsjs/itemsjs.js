(function (global, factory) {
  typeof exports === 'object' && typeof module !== 'undefined' ? module.exports = factory() :
  typeof define === 'function' && define.amd ? define(factory) :
  (global = typeof globalThis !== 'undefined' ? globalThis : global || self, global.ItemsJS = factory());
})(this, (function () { 'use strict';

  /** Detect free variable `global` from Node.js. */
  var freeGlobal = typeof global == 'object' && global && global.Object === Object && global;

  var freeGlobal$1 = freeGlobal;

  /** Detect free variable `self`. */
  var freeSelf = typeof self == 'object' && self && self.Object === Object && self;

  /** Used as a reference to the global object. */
  var root = freeGlobal$1 || freeSelf || Function('return this')();

  var root$1 = root;

  /** Built-in value references. */
  var Symbol$1 = root$1.Symbol;

  var Symbol$2 = Symbol$1;

  /** Used for built-in method references. */
  var objectProto$e = Object.prototype;

  /** Used to check objects for own properties. */
  var hasOwnProperty$b = objectProto$e.hasOwnProperty;

  /**
   * Used to resolve the
   * [`toStringTag`](http://ecma-international.org/ecma-262/7.0/#sec-object.prototype.tostring)
   * of values.
   */
  var nativeObjectToString$1 = objectProto$e.toString;

  /** Built-in value references. */
  var symToStringTag$1 = Symbol$2 ? Symbol$2.toStringTag : undefined;

  /**
   * A specialized version of `baseGetTag` which ignores `Symbol.toStringTag` values.
   *
   * @private
   * @param {*} value The value to query.
   * @returns {string} Returns the raw `toStringTag`.
   */
  function getRawTag(value) {
    var isOwn = hasOwnProperty$b.call(value, symToStringTag$1),
        tag = value[symToStringTag$1];

    try {
      value[symToStringTag$1] = undefined;
      var unmasked = true;
    } catch (e) {}

    var result = nativeObjectToString$1.call(value);
    if (unmasked) {
      if (isOwn) {
        value[symToStringTag$1] = tag;
      } else {
        delete value[symToStringTag$1];
      }
    }
    return result;
  }

  /** Used for built-in method references. */
  var objectProto$d = Object.prototype;

  /**
   * Used to resolve the
   * [`toStringTag`](http://ecma-international.org/ecma-262/7.0/#sec-object.prototype.tostring)
   * of values.
   */
  var nativeObjectToString = objectProto$d.toString;

  /**
   * Converts `value` to a string using `Object.prototype.toString`.
   *
   * @private
   * @param {*} value The value to convert.
   * @returns {string} Returns the converted string.
   */
  function objectToString(value) {
    return nativeObjectToString.call(value);
  }

  /** `Object#toString` result references. */
  var nullTag = '[object Null]',
      undefinedTag = '[object Undefined]';

  /** Built-in value references. */
  var symToStringTag = Symbol$2 ? Symbol$2.toStringTag : undefined;

  /**
   * The base implementation of `getTag` without fallbacks for buggy environments.
   *
   * @private
   * @param {*} value The value to query.
   * @returns {string} Returns the `toStringTag`.
   */
  function baseGetTag(value) {
    if (value == null) {
      return value === undefined ? undefinedTag : nullTag;
    }
    return (symToStringTag && symToStringTag in Object(value))
      ? getRawTag(value)
      : objectToString(value);
  }

  /**
   * Checks if `value` is object-like. A value is object-like if it's not `null`
   * and has a `typeof` result of "object".
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is object-like, else `false`.
   * @example
   *
   * _.isObjectLike({});
   * // => true
   *
   * _.isObjectLike([1, 2, 3]);
   * // => true
   *
   * _.isObjectLike(_.noop);
   * // => false
   *
   * _.isObjectLike(null);
   * // => false
   */
  function isObjectLike(value) {
    return value != null && typeof value == 'object';
  }

  /** `Object#toString` result references. */
  var symbolTag$3 = '[object Symbol]';

  /**
   * Checks if `value` is classified as a `Symbol` primitive or object.
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a symbol, else `false`.
   * @example
   *
   * _.isSymbol(Symbol.iterator);
   * // => true
   *
   * _.isSymbol('abc');
   * // => false
   */
  function isSymbol(value) {
    return typeof value == 'symbol' ||
      (isObjectLike(value) && baseGetTag(value) == symbolTag$3);
  }

  /**
   * A specialized version of `_.map` for arrays without support for iteratee
   * shorthands.
   *
   * @private
   * @param {Array} [array] The array to iterate over.
   * @param {Function} iteratee The function invoked per iteration.
   * @returns {Array} Returns the new mapped array.
   */
  function arrayMap(array, iteratee) {
    var index = -1,
        length = array == null ? 0 : array.length,
        result = Array(length);

    while (++index < length) {
      result[index] = iteratee(array[index], index, array);
    }
    return result;
  }

  /**
   * Checks if `value` is classified as an `Array` object.
   *
   * @static
   * @memberOf _
   * @since 0.1.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is an array, else `false`.
   * @example
   *
   * _.isArray([1, 2, 3]);
   * // => true
   *
   * _.isArray(document.body.children);
   * // => false
   *
   * _.isArray('abc');
   * // => false
   *
   * _.isArray(_.noop);
   * // => false
   */
  var isArray = Array.isArray;

  var isArray$1 = isArray;

  /** Used as references for various `Number` constants. */
  var INFINITY$1 = 1 / 0;

  /** Used to convert symbols to primitives and strings. */
  var symbolProto$2 = Symbol$2 ? Symbol$2.prototype : undefined,
      symbolToString = symbolProto$2 ? symbolProto$2.toString : undefined;

  /**
   * The base implementation of `_.toString` which doesn't convert nullish
   * values to empty strings.
   *
   * @private
   * @param {*} value The value to process.
   * @returns {string} Returns the string.
   */
  function baseToString(value) {
    // Exit early for strings to avoid a performance hit in some environments.
    if (typeof value == 'string') {
      return value;
    }
    if (isArray$1(value)) {
      // Recursively convert values (susceptible to call stack limits).
      return arrayMap(value, baseToString) + '';
    }
    if (isSymbol(value)) {
      return symbolToString ? symbolToString.call(value) : '';
    }
    var result = (value + '');
    return (result == '0' && (1 / value) == -INFINITY$1) ? '-0' : result;
  }

  /**
   * Checks if `value` is the
   * [language type](http://www.ecma-international.org/ecma-262/7.0/#sec-ecmascript-language-types)
   * of `Object`. (e.g. arrays, functions, objects, regexes, `new Number(0)`, and `new String('')`)
   *
   * @static
   * @memberOf _
   * @since 0.1.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is an object, else `false`.
   * @example
   *
   * _.isObject({});
   * // => true
   *
   * _.isObject([1, 2, 3]);
   * // => true
   *
   * _.isObject(_.noop);
   * // => true
   *
   * _.isObject(null);
   * // => false
   */
  function isObject(value) {
    var type = typeof value;
    return value != null && (type == 'object' || type == 'function');
  }

  /**
   * This method returns the first argument it receives.
   *
   * @static
   * @since 0.1.0
   * @memberOf _
   * @category Util
   * @param {*} value Any value.
   * @returns {*} Returns `value`.
   * @example
   *
   * var object = { 'a': 1 };
   *
   * console.log(_.identity(object) === object);
   * // => true
   */
  function identity(value) {
    return value;
  }

  /** `Object#toString` result references. */
  var asyncTag = '[object AsyncFunction]',
      funcTag$2 = '[object Function]',
      genTag$1 = '[object GeneratorFunction]',
      proxyTag = '[object Proxy]';

  /**
   * Checks if `value` is classified as a `Function` object.
   *
   * @static
   * @memberOf _
   * @since 0.1.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a function, else `false`.
   * @example
   *
   * _.isFunction(_);
   * // => true
   *
   * _.isFunction(/abc/);
   * // => false
   */
  function isFunction(value) {
    if (!isObject(value)) {
      return false;
    }
    // The use of `Object#toString` avoids issues with the `typeof` operator
    // in Safari 9 which returns 'object' for typed arrays and other constructors.
    var tag = baseGetTag(value);
    return tag == funcTag$2 || tag == genTag$1 || tag == asyncTag || tag == proxyTag;
  }

  /** Used to detect overreaching core-js shims. */
  var coreJsData = root$1['__core-js_shared__'];

  var coreJsData$1 = coreJsData;

  /** Used to detect methods masquerading as native. */
  var maskSrcKey = (function() {
    var uid = /[^.]+$/.exec(coreJsData$1 && coreJsData$1.keys && coreJsData$1.keys.IE_PROTO || '');
    return uid ? ('Symbol(src)_1.' + uid) : '';
  }());

  /**
   * Checks if `func` has its source masked.
   *
   * @private
   * @param {Function} func The function to check.
   * @returns {boolean} Returns `true` if `func` is masked, else `false`.
   */
  function isMasked(func) {
    return !!maskSrcKey && (maskSrcKey in func);
  }

  /** Used for built-in method references. */
  var funcProto$1 = Function.prototype;

  /** Used to resolve the decompiled source of functions. */
  var funcToString$1 = funcProto$1.toString;

  /**
   * Converts `func` to its source code.
   *
   * @private
   * @param {Function} func The function to convert.
   * @returns {string} Returns the source code.
   */
  function toSource(func) {
    if (func != null) {
      try {
        return funcToString$1.call(func);
      } catch (e) {}
      try {
        return (func + '');
      } catch (e) {}
    }
    return '';
  }

  /**
   * Used to match `RegExp`
   * [syntax characters](http://ecma-international.org/ecma-262/7.0/#sec-patterns).
   */
  var reRegExpChar = /[\\^$.*+?()[\]{}|]/g;

  /** Used to detect host constructors (Safari). */
  var reIsHostCtor = /^\[object .+?Constructor\]$/;

  /** Used for built-in method references. */
  var funcProto = Function.prototype,
      objectProto$c = Object.prototype;

  /** Used to resolve the decompiled source of functions. */
  var funcToString = funcProto.toString;

  /** Used to check objects for own properties. */
  var hasOwnProperty$a = objectProto$c.hasOwnProperty;

  /** Used to detect if a method is native. */
  var reIsNative = RegExp('^' +
    funcToString.call(hasOwnProperty$a).replace(reRegExpChar, '\\$&')
    .replace(/hasOwnProperty|(function).*?(?=\\\()| for .+?(?=\\\])/g, '$1.*?') + '$'
  );

  /**
   * The base implementation of `_.isNative` without bad shim checks.
   *
   * @private
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a native function,
   *  else `false`.
   */
  function baseIsNative(value) {
    if (!isObject(value) || isMasked(value)) {
      return false;
    }
    var pattern = isFunction(value) ? reIsNative : reIsHostCtor;
    return pattern.test(toSource(value));
  }

  /**
   * Gets the value at `key` of `object`.
   *
   * @private
   * @param {Object} [object] The object to query.
   * @param {string} key The key of the property to get.
   * @returns {*} Returns the property value.
   */
  function getValue(object, key) {
    return object == null ? undefined : object[key];
  }

  /**
   * Gets the native function at `key` of `object`.
   *
   * @private
   * @param {Object} object The object to query.
   * @param {string} key The key of the method to get.
   * @returns {*} Returns the function if it's native, else `undefined`.
   */
  function getNative(object, key) {
    var value = getValue(object, key);
    return baseIsNative(value) ? value : undefined;
  }

  /* Built-in method references that are verified to be native. */
  var WeakMap = getNative(root$1, 'WeakMap');

  var WeakMap$1 = WeakMap;

  /** Built-in value references. */
  var objectCreate = Object.create;

  /**
   * The base implementation of `_.create` without support for assigning
   * properties to the created object.
   *
   * @private
   * @param {Object} proto The object to inherit from.
   * @returns {Object} Returns the new object.
   */
  var baseCreate = (function() {
    function object() {}
    return function(proto) {
      if (!isObject(proto)) {
        return {};
      }
      if (objectCreate) {
        return objectCreate(proto);
      }
      object.prototype = proto;
      var result = new object;
      object.prototype = undefined;
      return result;
    };
  }());

  var baseCreate$1 = baseCreate;

  /**
   * A faster alternative to `Function#apply`, this function invokes `func`
   * with the `this` binding of `thisArg` and the arguments of `args`.
   *
   * @private
   * @param {Function} func The function to invoke.
   * @param {*} thisArg The `this` binding of `func`.
   * @param {Array} args The arguments to invoke `func` with.
   * @returns {*} Returns the result of `func`.
   */
  function apply(func, thisArg, args) {
    switch (args.length) {
      case 0: return func.call(thisArg);
      case 1: return func.call(thisArg, args[0]);
      case 2: return func.call(thisArg, args[0], args[1]);
      case 3: return func.call(thisArg, args[0], args[1], args[2]);
    }
    return func.apply(thisArg, args);
  }

  /**
   * Copies the values of `source` to `array`.
   *
   * @private
   * @param {Array} source The array to copy values from.
   * @param {Array} [array=[]] The array to copy values to.
   * @returns {Array} Returns `array`.
   */
  function copyArray(source, array) {
    var index = -1,
        length = source.length;

    array || (array = Array(length));
    while (++index < length) {
      array[index] = source[index];
    }
    return array;
  }

  /** Used to detect hot functions by number of calls within a span of milliseconds. */
  var HOT_COUNT = 800,
      HOT_SPAN = 16;

  /* Built-in method references for those with the same name as other `lodash` methods. */
  var nativeNow = Date.now;

  /**
   * Creates a function that'll short out and invoke `identity` instead
   * of `func` when it's called `HOT_COUNT` or more times in `HOT_SPAN`
   * milliseconds.
   *
   * @private
   * @param {Function} func The function to restrict.
   * @returns {Function} Returns the new shortable function.
   */
  function shortOut(func) {
    var count = 0,
        lastCalled = 0;

    return function() {
      var stamp = nativeNow(),
          remaining = HOT_SPAN - (stamp - lastCalled);

      lastCalled = stamp;
      if (remaining > 0) {
        if (++count >= HOT_COUNT) {
          return arguments[0];
        }
      } else {
        count = 0;
      }
      return func.apply(undefined, arguments);
    };
  }

  /**
   * Creates a function that returns `value`.
   *
   * @static
   * @memberOf _
   * @since 2.4.0
   * @category Util
   * @param {*} value The value to return from the new function.
   * @returns {Function} Returns the new constant function.
   * @example
   *
   * var objects = _.times(2, _.constant({ 'a': 1 }));
   *
   * console.log(objects);
   * // => [{ 'a': 1 }, { 'a': 1 }]
   *
   * console.log(objects[0] === objects[1]);
   * // => true
   */
  function constant(value) {
    return function() {
      return value;
    };
  }

  var defineProperty = (function() {
    try {
      var func = getNative(Object, 'defineProperty');
      func({}, '', {});
      return func;
    } catch (e) {}
  }());

  var defineProperty$1 = defineProperty;

  /**
   * The base implementation of `setToString` without support for hot loop shorting.
   *
   * @private
   * @param {Function} func The function to modify.
   * @param {Function} string The `toString` result.
   * @returns {Function} Returns `func`.
   */
  var baseSetToString = !defineProperty$1 ? identity : function(func, string) {
    return defineProperty$1(func, 'toString', {
      'configurable': true,
      'enumerable': false,
      'value': constant(string),
      'writable': true
    });
  };

  var baseSetToString$1 = baseSetToString;

  /**
   * Sets the `toString` method of `func` to return `string`.
   *
   * @private
   * @param {Function} func The function to modify.
   * @param {Function} string The `toString` result.
   * @returns {Function} Returns `func`.
   */
  var setToString = shortOut(baseSetToString$1);

  var setToString$1 = setToString;

  /**
   * A specialized version of `_.forEach` for arrays without support for
   * iteratee shorthands.
   *
   * @private
   * @param {Array} [array] The array to iterate over.
   * @param {Function} iteratee The function invoked per iteration.
   * @returns {Array} Returns `array`.
   */
  function arrayEach(array, iteratee) {
    var index = -1,
        length = array == null ? 0 : array.length;

    while (++index < length) {
      if (iteratee(array[index], index, array) === false) {
        break;
      }
    }
    return array;
  }

  /**
   * The base implementation of `_.findIndex` and `_.findLastIndex` without
   * support for iteratee shorthands.
   *
   * @private
   * @param {Array} array The array to inspect.
   * @param {Function} predicate The function invoked per iteration.
   * @param {number} fromIndex The index to search from.
   * @param {boolean} [fromRight] Specify iterating from right to left.
   * @returns {number} Returns the index of the matched value, else `-1`.
   */
  function baseFindIndex(array, predicate, fromIndex, fromRight) {
    var length = array.length,
        index = fromIndex + (fromRight ? 1 : -1);

    while ((fromRight ? index-- : ++index < length)) {
      if (predicate(array[index], index, array)) {
        return index;
      }
    }
    return -1;
  }

  /**
   * The base implementation of `_.isNaN` without support for number objects.
   *
   * @private
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is `NaN`, else `false`.
   */
  function baseIsNaN(value) {
    return value !== value;
  }

  /**
   * A specialized version of `_.indexOf` which performs strict equality
   * comparisons of values, i.e. `===`.
   *
   * @private
   * @param {Array} array The array to inspect.
   * @param {*} value The value to search for.
   * @param {number} fromIndex The index to search from.
   * @returns {number} Returns the index of the matched value, else `-1`.
   */
  function strictIndexOf(array, value, fromIndex) {
    var index = fromIndex - 1,
        length = array.length;

    while (++index < length) {
      if (array[index] === value) {
        return index;
      }
    }
    return -1;
  }

  /**
   * The base implementation of `_.indexOf` without `fromIndex` bounds checks.
   *
   * @private
   * @param {Array} array The array to inspect.
   * @param {*} value The value to search for.
   * @param {number} fromIndex The index to search from.
   * @returns {number} Returns the index of the matched value, else `-1`.
   */
  function baseIndexOf(array, value, fromIndex) {
    return value === value
      ? strictIndexOf(array, value, fromIndex)
      : baseFindIndex(array, baseIsNaN, fromIndex);
  }

  /**
   * A specialized version of `_.includes` for arrays without support for
   * specifying an index to search from.
   *
   * @private
   * @param {Array} [array] The array to inspect.
   * @param {*} target The value to search for.
   * @returns {boolean} Returns `true` if `target` is found, else `false`.
   */
  function arrayIncludes(array, value) {
    var length = array == null ? 0 : array.length;
    return !!length && baseIndexOf(array, value, 0) > -1;
  }

  /** Used as references for various `Number` constants. */
  var MAX_SAFE_INTEGER$1 = 9007199254740991;

  /** Used to detect unsigned integer values. */
  var reIsUint = /^(?:0|[1-9]\d*)$/;

  /**
   * Checks if `value` is a valid array-like index.
   *
   * @private
   * @param {*} value The value to check.
   * @param {number} [length=MAX_SAFE_INTEGER] The upper bounds of a valid index.
   * @returns {boolean} Returns `true` if `value` is a valid index, else `false`.
   */
  function isIndex(value, length) {
    var type = typeof value;
    length = length == null ? MAX_SAFE_INTEGER$1 : length;

    return !!length &&
      (type == 'number' ||
        (type != 'symbol' && reIsUint.test(value))) &&
          (value > -1 && value % 1 == 0 && value < length);
  }

  /**
   * The base implementation of `assignValue` and `assignMergeValue` without
   * value checks.
   *
   * @private
   * @param {Object} object The object to modify.
   * @param {string} key The key of the property to assign.
   * @param {*} value The value to assign.
   */
  function baseAssignValue(object, key, value) {
    if (key == '__proto__' && defineProperty$1) {
      defineProperty$1(object, key, {
        'configurable': true,
        'enumerable': true,
        'value': value,
        'writable': true
      });
    } else {
      object[key] = value;
    }
  }

  /**
   * Performs a
   * [`SameValueZero`](http://ecma-international.org/ecma-262/7.0/#sec-samevaluezero)
   * comparison between two values to determine if they are equivalent.
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Lang
   * @param {*} value The value to compare.
   * @param {*} other The other value to compare.
   * @returns {boolean} Returns `true` if the values are equivalent, else `false`.
   * @example
   *
   * var object = { 'a': 1 };
   * var other = { 'a': 1 };
   *
   * _.eq(object, object);
   * // => true
   *
   * _.eq(object, other);
   * // => false
   *
   * _.eq('a', 'a');
   * // => true
   *
   * _.eq('a', Object('a'));
   * // => false
   *
   * _.eq(NaN, NaN);
   * // => true
   */
  function eq(value, other) {
    return value === other || (value !== value && other !== other);
  }

  /** Used for built-in method references. */
  var objectProto$b = Object.prototype;

  /** Used to check objects for own properties. */
  var hasOwnProperty$9 = objectProto$b.hasOwnProperty;

  /**
   * Assigns `value` to `key` of `object` if the existing value is not equivalent
   * using [`SameValueZero`](http://ecma-international.org/ecma-262/7.0/#sec-samevaluezero)
   * for equality comparisons.
   *
   * @private
   * @param {Object} object The object to modify.
   * @param {string} key The key of the property to assign.
   * @param {*} value The value to assign.
   */
  function assignValue(object, key, value) {
    var objValue = object[key];
    if (!(hasOwnProperty$9.call(object, key) && eq(objValue, value)) ||
        (value === undefined && !(key in object))) {
      baseAssignValue(object, key, value);
    }
  }

  /**
   * Copies properties of `source` to `object`.
   *
   * @private
   * @param {Object} source The object to copy properties from.
   * @param {Array} props The property identifiers to copy.
   * @param {Object} [object={}] The object to copy properties to.
   * @param {Function} [customizer] The function to customize copied values.
   * @returns {Object} Returns `object`.
   */
  function copyObject(source, props, object, customizer) {
    var isNew = !object;
    object || (object = {});

    var index = -1,
        length = props.length;

    while (++index < length) {
      var key = props[index];

      var newValue = customizer
        ? customizer(object[key], source[key], key, object, source)
        : undefined;

      if (newValue === undefined) {
        newValue = source[key];
      }
      if (isNew) {
        baseAssignValue(object, key, newValue);
      } else {
        assignValue(object, key, newValue);
      }
    }
    return object;
  }

  /* Built-in method references for those with the same name as other `lodash` methods. */
  var nativeMax = Math.max;

  /**
   * A specialized version of `baseRest` which transforms the rest array.
   *
   * @private
   * @param {Function} func The function to apply a rest parameter to.
   * @param {number} [start=func.length-1] The start position of the rest parameter.
   * @param {Function} transform The rest array transform.
   * @returns {Function} Returns the new function.
   */
  function overRest(func, start, transform) {
    start = nativeMax(start === undefined ? (func.length - 1) : start, 0);
    return function() {
      var args = arguments,
          index = -1,
          length = nativeMax(args.length - start, 0),
          array = Array(length);

      while (++index < length) {
        array[index] = args[start + index];
      }
      index = -1;
      var otherArgs = Array(start + 1);
      while (++index < start) {
        otherArgs[index] = args[index];
      }
      otherArgs[start] = transform(array);
      return apply(func, this, otherArgs);
    };
  }

  /**
   * The base implementation of `_.rest` which doesn't validate or coerce arguments.
   *
   * @private
   * @param {Function} func The function to apply a rest parameter to.
   * @param {number} [start=func.length-1] The start position of the rest parameter.
   * @returns {Function} Returns the new function.
   */
  function baseRest(func, start) {
    return setToString$1(overRest(func, start, identity), func + '');
  }

  /** Used as references for various `Number` constants. */
  var MAX_SAFE_INTEGER = 9007199254740991;

  /**
   * Checks if `value` is a valid array-like length.
   *
   * **Note:** This method is loosely based on
   * [`ToLength`](http://ecma-international.org/ecma-262/7.0/#sec-tolength).
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a valid length, else `false`.
   * @example
   *
   * _.isLength(3);
   * // => true
   *
   * _.isLength(Number.MIN_VALUE);
   * // => false
   *
   * _.isLength(Infinity);
   * // => false
   *
   * _.isLength('3');
   * // => false
   */
  function isLength(value) {
    return typeof value == 'number' &&
      value > -1 && value % 1 == 0 && value <= MAX_SAFE_INTEGER;
  }

  /**
   * Checks if `value` is array-like. A value is considered array-like if it's
   * not a function and has a `value.length` that's an integer greater than or
   * equal to `0` and less than or equal to `Number.MAX_SAFE_INTEGER`.
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is array-like, else `false`.
   * @example
   *
   * _.isArrayLike([1, 2, 3]);
   * // => true
   *
   * _.isArrayLike(document.body.children);
   * // => true
   *
   * _.isArrayLike('abc');
   * // => true
   *
   * _.isArrayLike(_.noop);
   * // => false
   */
  function isArrayLike(value) {
    return value != null && isLength(value.length) && !isFunction(value);
  }

  /** Used for built-in method references. */
  var objectProto$a = Object.prototype;

  /**
   * Checks if `value` is likely a prototype object.
   *
   * @private
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a prototype, else `false`.
   */
  function isPrototype(value) {
    var Ctor = value && value.constructor,
        proto = (typeof Ctor == 'function' && Ctor.prototype) || objectProto$a;

    return value === proto;
  }

  /**
   * The base implementation of `_.times` without support for iteratee shorthands
   * or max array length checks.
   *
   * @private
   * @param {number} n The number of times to invoke `iteratee`.
   * @param {Function} iteratee The function invoked per iteration.
   * @returns {Array} Returns the array of results.
   */
  function baseTimes(n, iteratee) {
    var index = -1,
        result = Array(n);

    while (++index < n) {
      result[index] = iteratee(index);
    }
    return result;
  }

  /** `Object#toString` result references. */
  var argsTag$3 = '[object Arguments]';

  /**
   * The base implementation of `_.isArguments`.
   *
   * @private
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is an `arguments` object,
   */
  function baseIsArguments(value) {
    return isObjectLike(value) && baseGetTag(value) == argsTag$3;
  }

  /** Used for built-in method references. */
  var objectProto$9 = Object.prototype;

  /** Used to check objects for own properties. */
  var hasOwnProperty$8 = objectProto$9.hasOwnProperty;

  /** Built-in value references. */
  var propertyIsEnumerable$1 = objectProto$9.propertyIsEnumerable;

  /**
   * Checks if `value` is likely an `arguments` object.
   *
   * @static
   * @memberOf _
   * @since 0.1.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is an `arguments` object,
   *  else `false`.
   * @example
   *
   * _.isArguments(function() { return arguments; }());
   * // => true
   *
   * _.isArguments([1, 2, 3]);
   * // => false
   */
  var isArguments = baseIsArguments(function() { return arguments; }()) ? baseIsArguments : function(value) {
    return isObjectLike(value) && hasOwnProperty$8.call(value, 'callee') &&
      !propertyIsEnumerable$1.call(value, 'callee');
  };

  var isArguments$1 = isArguments;

  /**
   * This method returns `false`.
   *
   * @static
   * @memberOf _
   * @since 4.13.0
   * @category Util
   * @returns {boolean} Returns `false`.
   * @example
   *
   * _.times(2, _.stubFalse);
   * // => [false, false]
   */
  function stubFalse() {
    return false;
  }

  /** Detect free variable `exports`. */
  var freeExports$2 = typeof exports == 'object' && exports && !exports.nodeType && exports;

  /** Detect free variable `module`. */
  var freeModule$2 = freeExports$2 && typeof module == 'object' && module && !module.nodeType && module;

  /** Detect the popular CommonJS extension `module.exports`. */
  var moduleExports$2 = freeModule$2 && freeModule$2.exports === freeExports$2;

  /** Built-in value references. */
  var Buffer$1 = moduleExports$2 ? root$1.Buffer : undefined;

  /* Built-in method references for those with the same name as other `lodash` methods. */
  var nativeIsBuffer = Buffer$1 ? Buffer$1.isBuffer : undefined;

  /**
   * Checks if `value` is a buffer.
   *
   * @static
   * @memberOf _
   * @since 4.3.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a buffer, else `false`.
   * @example
   *
   * _.isBuffer(new Buffer(2));
   * // => true
   *
   * _.isBuffer(new Uint8Array(2));
   * // => false
   */
  var isBuffer = nativeIsBuffer || stubFalse;

  var isBuffer$1 = isBuffer;

  /** `Object#toString` result references. */
  var argsTag$2 = '[object Arguments]',
      arrayTag$2 = '[object Array]',
      boolTag$3 = '[object Boolean]',
      dateTag$3 = '[object Date]',
      errorTag$2 = '[object Error]',
      funcTag$1 = '[object Function]',
      mapTag$5 = '[object Map]',
      numberTag$3 = '[object Number]',
      objectTag$3 = '[object Object]',
      regexpTag$3 = '[object RegExp]',
      setTag$5 = '[object Set]',
      stringTag$3 = '[object String]',
      weakMapTag$2 = '[object WeakMap]';

  var arrayBufferTag$3 = '[object ArrayBuffer]',
      dataViewTag$4 = '[object DataView]',
      float32Tag$2 = '[object Float32Array]',
      float64Tag$2 = '[object Float64Array]',
      int8Tag$2 = '[object Int8Array]',
      int16Tag$2 = '[object Int16Array]',
      int32Tag$2 = '[object Int32Array]',
      uint8Tag$2 = '[object Uint8Array]',
      uint8ClampedTag$2 = '[object Uint8ClampedArray]',
      uint16Tag$2 = '[object Uint16Array]',
      uint32Tag$2 = '[object Uint32Array]';

  /** Used to identify `toStringTag` values of typed arrays. */
  var typedArrayTags = {};
  typedArrayTags[float32Tag$2] = typedArrayTags[float64Tag$2] =
  typedArrayTags[int8Tag$2] = typedArrayTags[int16Tag$2] =
  typedArrayTags[int32Tag$2] = typedArrayTags[uint8Tag$2] =
  typedArrayTags[uint8ClampedTag$2] = typedArrayTags[uint16Tag$2] =
  typedArrayTags[uint32Tag$2] = true;
  typedArrayTags[argsTag$2] = typedArrayTags[arrayTag$2] =
  typedArrayTags[arrayBufferTag$3] = typedArrayTags[boolTag$3] =
  typedArrayTags[dataViewTag$4] = typedArrayTags[dateTag$3] =
  typedArrayTags[errorTag$2] = typedArrayTags[funcTag$1] =
  typedArrayTags[mapTag$5] = typedArrayTags[numberTag$3] =
  typedArrayTags[objectTag$3] = typedArrayTags[regexpTag$3] =
  typedArrayTags[setTag$5] = typedArrayTags[stringTag$3] =
  typedArrayTags[weakMapTag$2] = false;

  /**
   * The base implementation of `_.isTypedArray` without Node.js optimizations.
   *
   * @private
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a typed array, else `false`.
   */
  function baseIsTypedArray(value) {
    return isObjectLike(value) &&
      isLength(value.length) && !!typedArrayTags[baseGetTag(value)];
  }

  /**
   * The base implementation of `_.unary` without support for storing metadata.
   *
   * @private
   * @param {Function} func The function to cap arguments for.
   * @returns {Function} Returns the new capped function.
   */
  function baseUnary(func) {
    return function(value) {
      return func(value);
    };
  }

  /** Detect free variable `exports`. */
  var freeExports$1 = typeof exports == 'object' && exports && !exports.nodeType && exports;

  /** Detect free variable `module`. */
  var freeModule$1 = freeExports$1 && typeof module == 'object' && module && !module.nodeType && module;

  /** Detect the popular CommonJS extension `module.exports`. */
  var moduleExports$1 = freeModule$1 && freeModule$1.exports === freeExports$1;

  /** Detect free variable `process` from Node.js. */
  var freeProcess = moduleExports$1 && freeGlobal$1.process;

  /** Used to access faster Node.js helpers. */
  var nodeUtil = (function() {
    try {
      // Use `util.types` for Node.js 10+.
      var types = freeModule$1 && freeModule$1.require && freeModule$1.require('util').types;

      if (types) {
        return types;
      }

      // Legacy `process.binding('util')` for Node.js < 10.
      return freeProcess && freeProcess.binding && freeProcess.binding('util');
    } catch (e) {}
  }());

  var nodeUtil$1 = nodeUtil;

  /* Node.js helper references. */
  var nodeIsTypedArray = nodeUtil$1 && nodeUtil$1.isTypedArray;

  /**
   * Checks if `value` is classified as a typed array.
   *
   * @static
   * @memberOf _
   * @since 3.0.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a typed array, else `false`.
   * @example
   *
   * _.isTypedArray(new Uint8Array);
   * // => true
   *
   * _.isTypedArray([]);
   * // => false
   */
  var isTypedArray = nodeIsTypedArray ? baseUnary(nodeIsTypedArray) : baseIsTypedArray;

  var isTypedArray$1 = isTypedArray;

  /** Used for built-in method references. */
  var objectProto$8 = Object.prototype;

  /** Used to check objects for own properties. */
  var hasOwnProperty$7 = objectProto$8.hasOwnProperty;

  /**
   * Creates an array of the enumerable property names of the array-like `value`.
   *
   * @private
   * @param {*} value The value to query.
   * @param {boolean} inherited Specify returning inherited property names.
   * @returns {Array} Returns the array of property names.
   */
  function arrayLikeKeys(value, inherited) {
    var isArr = isArray$1(value),
        isArg = !isArr && isArguments$1(value),
        isBuff = !isArr && !isArg && isBuffer$1(value),
        isType = !isArr && !isArg && !isBuff && isTypedArray$1(value),
        skipIndexes = isArr || isArg || isBuff || isType,
        result = skipIndexes ? baseTimes(value.length, String) : [],
        length = result.length;

    for (var key in value) {
      if ((inherited || hasOwnProperty$7.call(value, key)) &&
          !(skipIndexes && (
             // Safari 9 has enumerable `arguments.length` in strict mode.
             key == 'length' ||
             // Node.js 0.10 has enumerable non-index properties on buffers.
             (isBuff && (key == 'offset' || key == 'parent')) ||
             // PhantomJS 2 has enumerable non-index properties on typed arrays.
             (isType && (key == 'buffer' || key == 'byteLength' || key == 'byteOffset')) ||
             // Skip index properties.
             isIndex(key, length)
          ))) {
        result.push(key);
      }
    }
    return result;
  }

  /**
   * Creates a unary function that invokes `func` with its argument transformed.
   *
   * @private
   * @param {Function} func The function to wrap.
   * @param {Function} transform The argument transform.
   * @returns {Function} Returns the new function.
   */
  function overArg(func, transform) {
    return function(arg) {
      return func(transform(arg));
    };
  }

  /* Built-in method references for those with the same name as other `lodash` methods. */
  var nativeKeys = overArg(Object.keys, Object);

  var nativeKeys$1 = nativeKeys;

  /** Used for built-in method references. */
  var objectProto$7 = Object.prototype;

  /** Used to check objects for own properties. */
  var hasOwnProperty$6 = objectProto$7.hasOwnProperty;

  /**
   * The base implementation of `_.keys` which doesn't treat sparse arrays as dense.
   *
   * @private
   * @param {Object} object The object to query.
   * @returns {Array} Returns the array of property names.
   */
  function baseKeys(object) {
    if (!isPrototype(object)) {
      return nativeKeys$1(object);
    }
    var result = [];
    for (var key in Object(object)) {
      if (hasOwnProperty$6.call(object, key) && key != 'constructor') {
        result.push(key);
      }
    }
    return result;
  }

  /**
   * Creates an array of the own enumerable property names of `object`.
   *
   * **Note:** Non-object values are coerced to objects. See the
   * [ES spec](http://ecma-international.org/ecma-262/7.0/#sec-object.keys)
   * for more details.
   *
   * @static
   * @since 0.1.0
   * @memberOf _
   * @category Object
   * @param {Object} object The object to query.
   * @returns {Array} Returns the array of property names.
   * @example
   *
   * function Foo() {
   *   this.a = 1;
   *   this.b = 2;
   * }
   *
   * Foo.prototype.c = 3;
   *
   * _.keys(new Foo);
   * // => ['a', 'b'] (iteration order is not guaranteed)
   *
   * _.keys('hi');
   * // => ['0', '1']
   */
  function keys(object) {
    return isArrayLike(object) ? arrayLikeKeys(object) : baseKeys(object);
  }

  /**
   * This function is like
   * [`Object.keys`](http://ecma-international.org/ecma-262/7.0/#sec-object.keys)
   * except that it includes inherited enumerable properties.
   *
   * @private
   * @param {Object} object The object to query.
   * @returns {Array} Returns the array of property names.
   */
  function nativeKeysIn(object) {
    var result = [];
    if (object != null) {
      for (var key in Object(object)) {
        result.push(key);
      }
    }
    return result;
  }

  /** Used for built-in method references. */
  var objectProto$6 = Object.prototype;

  /** Used to check objects for own properties. */
  var hasOwnProperty$5 = objectProto$6.hasOwnProperty;

  /**
   * The base implementation of `_.keysIn` which doesn't treat sparse arrays as dense.
   *
   * @private
   * @param {Object} object The object to query.
   * @returns {Array} Returns the array of property names.
   */
  function baseKeysIn(object) {
    if (!isObject(object)) {
      return nativeKeysIn(object);
    }
    var isProto = isPrototype(object),
        result = [];

    for (var key in object) {
      if (!(key == 'constructor' && (isProto || !hasOwnProperty$5.call(object, key)))) {
        result.push(key);
      }
    }
    return result;
  }

  /**
   * Creates an array of the own and inherited enumerable property names of `object`.
   *
   * **Note:** Non-object values are coerced to objects.
   *
   * @static
   * @memberOf _
   * @since 3.0.0
   * @category Object
   * @param {Object} object The object to query.
   * @returns {Array} Returns the array of property names.
   * @example
   *
   * function Foo() {
   *   this.a = 1;
   *   this.b = 2;
   * }
   *
   * Foo.prototype.c = 3;
   *
   * _.keysIn(new Foo);
   * // => ['a', 'b', 'c'] (iteration order is not guaranteed)
   */
  function keysIn(object) {
    return isArrayLike(object) ? arrayLikeKeys(object, true) : baseKeysIn(object);
  }

  /** Used to match property names within property paths. */
  var reIsDeepProp = /\.|\[(?:[^[\]]*|(["'])(?:(?!\1)[^\\]|\\.)*?\1)\]/,
      reIsPlainProp = /^\w*$/;

  /**
   * Checks if `value` is a property name and not a property path.
   *
   * @private
   * @param {*} value The value to check.
   * @param {Object} [object] The object to query keys on.
   * @returns {boolean} Returns `true` if `value` is a property name, else `false`.
   */
  function isKey(value, object) {
    if (isArray$1(value)) {
      return false;
    }
    var type = typeof value;
    if (type == 'number' || type == 'symbol' || type == 'boolean' ||
        value == null || isSymbol(value)) {
      return true;
    }
    return reIsPlainProp.test(value) || !reIsDeepProp.test(value) ||
      (object != null && value in Object(object));
  }

  /* Built-in method references that are verified to be native. */
  var nativeCreate = getNative(Object, 'create');

  var nativeCreate$1 = nativeCreate;

  /**
   * Removes all key-value entries from the hash.
   *
   * @private
   * @name clear
   * @memberOf Hash
   */
  function hashClear() {
    this.__data__ = nativeCreate$1 ? nativeCreate$1(null) : {};
    this.size = 0;
  }

  /**
   * Removes `key` and its value from the hash.
   *
   * @private
   * @name delete
   * @memberOf Hash
   * @param {Object} hash The hash to modify.
   * @param {string} key The key of the value to remove.
   * @returns {boolean} Returns `true` if the entry was removed, else `false`.
   */
  function hashDelete(key) {
    var result = this.has(key) && delete this.__data__[key];
    this.size -= result ? 1 : 0;
    return result;
  }

  /** Used to stand-in for `undefined` hash values. */
  var HASH_UNDEFINED$2 = '__lodash_hash_undefined__';

  /** Used for built-in method references. */
  var objectProto$5 = Object.prototype;

  /** Used to check objects for own properties. */
  var hasOwnProperty$4 = objectProto$5.hasOwnProperty;

  /**
   * Gets the hash value for `key`.
   *
   * @private
   * @name get
   * @memberOf Hash
   * @param {string} key The key of the value to get.
   * @returns {*} Returns the entry value.
   */
  function hashGet(key) {
    var data = this.__data__;
    if (nativeCreate$1) {
      var result = data[key];
      return result === HASH_UNDEFINED$2 ? undefined : result;
    }
    return hasOwnProperty$4.call(data, key) ? data[key] : undefined;
  }

  /** Used for built-in method references. */
  var objectProto$4 = Object.prototype;

  /** Used to check objects for own properties. */
  var hasOwnProperty$3 = objectProto$4.hasOwnProperty;

  /**
   * Checks if a hash value for `key` exists.
   *
   * @private
   * @name has
   * @memberOf Hash
   * @param {string} key The key of the entry to check.
   * @returns {boolean} Returns `true` if an entry for `key` exists, else `false`.
   */
  function hashHas(key) {
    var data = this.__data__;
    return nativeCreate$1 ? (data[key] !== undefined) : hasOwnProperty$3.call(data, key);
  }

  /** Used to stand-in for `undefined` hash values. */
  var HASH_UNDEFINED$1 = '__lodash_hash_undefined__';

  /**
   * Sets the hash `key` to `value`.
   *
   * @private
   * @name set
   * @memberOf Hash
   * @param {string} key The key of the value to set.
   * @param {*} value The value to set.
   * @returns {Object} Returns the hash instance.
   */
  function hashSet(key, value) {
    var data = this.__data__;
    this.size += this.has(key) ? 0 : 1;
    data[key] = (nativeCreate$1 && value === undefined) ? HASH_UNDEFINED$1 : value;
    return this;
  }

  /**
   * Creates a hash object.
   *
   * @private
   * @constructor
   * @param {Array} [entries] The key-value pairs to cache.
   */
  function Hash(entries) {
    var index = -1,
        length = entries == null ? 0 : entries.length;

    this.clear();
    while (++index < length) {
      var entry = entries[index];
      this.set(entry[0], entry[1]);
    }
  }

  // Add methods to `Hash`.
  Hash.prototype.clear = hashClear;
  Hash.prototype['delete'] = hashDelete;
  Hash.prototype.get = hashGet;
  Hash.prototype.has = hashHas;
  Hash.prototype.set = hashSet;

  /**
   * Removes all key-value entries from the list cache.
   *
   * @private
   * @name clear
   * @memberOf ListCache
   */
  function listCacheClear() {
    this.__data__ = [];
    this.size = 0;
  }

  /**
   * Gets the index at which the `key` is found in `array` of key-value pairs.
   *
   * @private
   * @param {Array} array The array to inspect.
   * @param {*} key The key to search for.
   * @returns {number} Returns the index of the matched value, else `-1`.
   */
  function assocIndexOf(array, key) {
    var length = array.length;
    while (length--) {
      if (eq(array[length][0], key)) {
        return length;
      }
    }
    return -1;
  }

  /** Used for built-in method references. */
  var arrayProto = Array.prototype;

  /** Built-in value references. */
  var splice = arrayProto.splice;

  /**
   * Removes `key` and its value from the list cache.
   *
   * @private
   * @name delete
   * @memberOf ListCache
   * @param {string} key The key of the value to remove.
   * @returns {boolean} Returns `true` if the entry was removed, else `false`.
   */
  function listCacheDelete(key) {
    var data = this.__data__,
        index = assocIndexOf(data, key);

    if (index < 0) {
      return false;
    }
    var lastIndex = data.length - 1;
    if (index == lastIndex) {
      data.pop();
    } else {
      splice.call(data, index, 1);
    }
    --this.size;
    return true;
  }

  /**
   * Gets the list cache value for `key`.
   *
   * @private
   * @name get
   * @memberOf ListCache
   * @param {string} key The key of the value to get.
   * @returns {*} Returns the entry value.
   */
  function listCacheGet(key) {
    var data = this.__data__,
        index = assocIndexOf(data, key);

    return index < 0 ? undefined : data[index][1];
  }

  /**
   * Checks if a list cache value for `key` exists.
   *
   * @private
   * @name has
   * @memberOf ListCache
   * @param {string} key The key of the entry to check.
   * @returns {boolean} Returns `true` if an entry for `key` exists, else `false`.
   */
  function listCacheHas(key) {
    return assocIndexOf(this.__data__, key) > -1;
  }

  /**
   * Sets the list cache `key` to `value`.
   *
   * @private
   * @name set
   * @memberOf ListCache
   * @param {string} key The key of the value to set.
   * @param {*} value The value to set.
   * @returns {Object} Returns the list cache instance.
   */
  function listCacheSet(key, value) {
    var data = this.__data__,
        index = assocIndexOf(data, key);

    if (index < 0) {
      ++this.size;
      data.push([key, value]);
    } else {
      data[index][1] = value;
    }
    return this;
  }

  /**
   * Creates an list cache object.
   *
   * @private
   * @constructor
   * @param {Array} [entries] The key-value pairs to cache.
   */
  function ListCache(entries) {
    var index = -1,
        length = entries == null ? 0 : entries.length;

    this.clear();
    while (++index < length) {
      var entry = entries[index];
      this.set(entry[0], entry[1]);
    }
  }

  // Add methods to `ListCache`.
  ListCache.prototype.clear = listCacheClear;
  ListCache.prototype['delete'] = listCacheDelete;
  ListCache.prototype.get = listCacheGet;
  ListCache.prototype.has = listCacheHas;
  ListCache.prototype.set = listCacheSet;

  /* Built-in method references that are verified to be native. */
  var Map$1 = getNative(root$1, 'Map');

  var Map$2 = Map$1;

  /**
   * Removes all key-value entries from the map.
   *
   * @private
   * @name clear
   * @memberOf MapCache
   */
  function mapCacheClear() {
    this.size = 0;
    this.__data__ = {
      'hash': new Hash,
      'map': new (Map$2 || ListCache),
      'string': new Hash
    };
  }

  /**
   * Checks if `value` is suitable for use as unique object key.
   *
   * @private
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is suitable, else `false`.
   */
  function isKeyable(value) {
    var type = typeof value;
    return (type == 'string' || type == 'number' || type == 'symbol' || type == 'boolean')
      ? (value !== '__proto__')
      : (value === null);
  }

  /**
   * Gets the data for `map`.
   *
   * @private
   * @param {Object} map The map to query.
   * @param {string} key The reference key.
   * @returns {*} Returns the map data.
   */
  function getMapData(map, key) {
    var data = map.__data__;
    return isKeyable(key)
      ? data[typeof key == 'string' ? 'string' : 'hash']
      : data.map;
  }

  /**
   * Removes `key` and its value from the map.
   *
   * @private
   * @name delete
   * @memberOf MapCache
   * @param {string} key The key of the value to remove.
   * @returns {boolean} Returns `true` if the entry was removed, else `false`.
   */
  function mapCacheDelete(key) {
    var result = getMapData(this, key)['delete'](key);
    this.size -= result ? 1 : 0;
    return result;
  }

  /**
   * Gets the map value for `key`.
   *
   * @private
   * @name get
   * @memberOf MapCache
   * @param {string} key The key of the value to get.
   * @returns {*} Returns the entry value.
   */
  function mapCacheGet(key) {
    return getMapData(this, key).get(key);
  }

  /**
   * Checks if a map value for `key` exists.
   *
   * @private
   * @name has
   * @memberOf MapCache
   * @param {string} key The key of the entry to check.
   * @returns {boolean} Returns `true` if an entry for `key` exists, else `false`.
   */
  function mapCacheHas(key) {
    return getMapData(this, key).has(key);
  }

  /**
   * Sets the map `key` to `value`.
   *
   * @private
   * @name set
   * @memberOf MapCache
   * @param {string} key The key of the value to set.
   * @param {*} value The value to set.
   * @returns {Object} Returns the map cache instance.
   */
  function mapCacheSet(key, value) {
    var data = getMapData(this, key),
        size = data.size;

    data.set(key, value);
    this.size += data.size == size ? 0 : 1;
    return this;
  }

  /**
   * Creates a map cache object to store key-value pairs.
   *
   * @private
   * @constructor
   * @param {Array} [entries] The key-value pairs to cache.
   */
  function MapCache(entries) {
    var index = -1,
        length = entries == null ? 0 : entries.length;

    this.clear();
    while (++index < length) {
      var entry = entries[index];
      this.set(entry[0], entry[1]);
    }
  }

  // Add methods to `MapCache`.
  MapCache.prototype.clear = mapCacheClear;
  MapCache.prototype['delete'] = mapCacheDelete;
  MapCache.prototype.get = mapCacheGet;
  MapCache.prototype.has = mapCacheHas;
  MapCache.prototype.set = mapCacheSet;

  /** Error message constants. */
  var FUNC_ERROR_TEXT = 'Expected a function';

  /**
   * Creates a function that memoizes the result of `func`. If `resolver` is
   * provided, it determines the cache key for storing the result based on the
   * arguments provided to the memoized function. By default, the first argument
   * provided to the memoized function is used as the map cache key. The `func`
   * is invoked with the `this` binding of the memoized function.
   *
   * **Note:** The cache is exposed as the `cache` property on the memoized
   * function. Its creation may be customized by replacing the `_.memoize.Cache`
   * constructor with one whose instances implement the
   * [`Map`](http://ecma-international.org/ecma-262/7.0/#sec-properties-of-the-map-prototype-object)
   * method interface of `clear`, `delete`, `get`, `has`, and `set`.
   *
   * @static
   * @memberOf _
   * @since 0.1.0
   * @category Function
   * @param {Function} func The function to have its output memoized.
   * @param {Function} [resolver] The function to resolve the cache key.
   * @returns {Function} Returns the new memoized function.
   * @example
   *
   * var object = { 'a': 1, 'b': 2 };
   * var other = { 'c': 3, 'd': 4 };
   *
   * var values = _.memoize(_.values);
   * values(object);
   * // => [1, 2]
   *
   * values(other);
   * // => [3, 4]
   *
   * object.a = 2;
   * values(object);
   * // => [1, 2]
   *
   * // Modify the result cache.
   * values.cache.set(object, ['a', 'b']);
   * values(object);
   * // => ['a', 'b']
   *
   * // Replace `_.memoize.Cache`.
   * _.memoize.Cache = WeakMap;
   */
  function memoize(func, resolver) {
    if (typeof func != 'function' || (resolver != null && typeof resolver != 'function')) {
      throw new TypeError(FUNC_ERROR_TEXT);
    }
    var memoized = function() {
      var args = arguments,
          key = resolver ? resolver.apply(this, args) : args[0],
          cache = memoized.cache;

      if (cache.has(key)) {
        return cache.get(key);
      }
      var result = func.apply(this, args);
      memoized.cache = cache.set(key, result) || cache;
      return result;
    };
    memoized.cache = new (memoize.Cache || MapCache);
    return memoized;
  }

  // Expose `MapCache`.
  memoize.Cache = MapCache;

  /** Used as the maximum memoize cache size. */
  var MAX_MEMOIZE_SIZE = 500;

  /**
   * A specialized version of `_.memoize` which clears the memoized function's
   * cache when it exceeds `MAX_MEMOIZE_SIZE`.
   *
   * @private
   * @param {Function} func The function to have its output memoized.
   * @returns {Function} Returns the new memoized function.
   */
  function memoizeCapped(func) {
    var result = memoize(func, function(key) {
      if (cache.size === MAX_MEMOIZE_SIZE) {
        cache.clear();
      }
      return key;
    });

    var cache = result.cache;
    return result;
  }

  /** Used to match property names within property paths. */
  var rePropName = /[^.[\]]+|\[(?:(-?\d+(?:\.\d+)?)|(["'])((?:(?!\2)[^\\]|\\.)*?)\2)\]|(?=(?:\.|\[\])(?:\.|\[\]|$))/g;

  /** Used to match backslashes in property paths. */
  var reEscapeChar = /\\(\\)?/g;

  /**
   * Converts `string` to a property path array.
   *
   * @private
   * @param {string} string The string to convert.
   * @returns {Array} Returns the property path array.
   */
  var stringToPath = memoizeCapped(function(string) {
    var result = [];
    if (string.charCodeAt(0) === 46 /* . */) {
      result.push('');
    }
    string.replace(rePropName, function(match, number, quote, subString) {
      result.push(quote ? subString.replace(reEscapeChar, '$1') : (number || match));
    });
    return result;
  });

  var stringToPath$1 = stringToPath;

  /**
   * Converts `value` to a string. An empty string is returned for `null`
   * and `undefined` values. The sign of `-0` is preserved.
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Lang
   * @param {*} value The value to convert.
   * @returns {string} Returns the converted string.
   * @example
   *
   * _.toString(null);
   * // => ''
   *
   * _.toString(-0);
   * // => '-0'
   *
   * _.toString([1, 2, 3]);
   * // => '1,2,3'
   */
  function toString(value) {
    return value == null ? '' : baseToString(value);
  }

  /**
   * Casts `value` to a path array if it's not one.
   *
   * @private
   * @param {*} value The value to inspect.
   * @param {Object} [object] The object to query keys on.
   * @returns {Array} Returns the cast property path array.
   */
  function castPath(value, object) {
    if (isArray$1(value)) {
      return value;
    }
    return isKey(value, object) ? [value] : stringToPath$1(toString(value));
  }

  /** Used as references for various `Number` constants. */
  var INFINITY = 1 / 0;

  /**
   * Converts `value` to a string key if it's not a string or symbol.
   *
   * @private
   * @param {*} value The value to inspect.
   * @returns {string|symbol} Returns the key.
   */
  function toKey(value) {
    if (typeof value == 'string' || isSymbol(value)) {
      return value;
    }
    var result = (value + '');
    return (result == '0' && (1 / value) == -INFINITY) ? '-0' : result;
  }

  /**
   * The base implementation of `_.get` without support for default values.
   *
   * @private
   * @param {Object} object The object to query.
   * @param {Array|string} path The path of the property to get.
   * @returns {*} Returns the resolved value.
   */
  function baseGet(object, path) {
    path = castPath(path, object);

    var index = 0,
        length = path.length;

    while (object != null && index < length) {
      object = object[toKey(path[index++])];
    }
    return (index && index == length) ? object : undefined;
  }

  /**
   * Gets the value at `path` of `object`. If the resolved value is
   * `undefined`, the `defaultValue` is returned in its place.
   *
   * @static
   * @memberOf _
   * @since 3.7.0
   * @category Object
   * @param {Object} object The object to query.
   * @param {Array|string} path The path of the property to get.
   * @param {*} [defaultValue] The value returned for `undefined` resolved values.
   * @returns {*} Returns the resolved value.
   * @example
   *
   * var object = { 'a': [{ 'b': { 'c': 3 } }] };
   *
   * _.get(object, 'a[0].b.c');
   * // => 3
   *
   * _.get(object, ['a', '0', 'b', 'c']);
   * // => 3
   *
   * _.get(object, 'a.b.c', 'default');
   * // => 'default'
   */
  function get(object, path, defaultValue) {
    var result = object == null ? undefined : baseGet(object, path);
    return result === undefined ? defaultValue : result;
  }

  /**
   * Appends the elements of `values` to `array`.
   *
   * @private
   * @param {Array} array The array to modify.
   * @param {Array} values The values to append.
   * @returns {Array} Returns `array`.
   */
  function arrayPush(array, values) {
    var index = -1,
        length = values.length,
        offset = array.length;

    while (++index < length) {
      array[offset + index] = values[index];
    }
    return array;
  }

  /** Built-in value references. */
  var getPrototype = overArg(Object.getPrototypeOf, Object);

  var getPrototype$1 = getPrototype;

  /**
   * Removes all key-value entries from the stack.
   *
   * @private
   * @name clear
   * @memberOf Stack
   */
  function stackClear() {
    this.__data__ = new ListCache;
    this.size = 0;
  }

  /**
   * Removes `key` and its value from the stack.
   *
   * @private
   * @name delete
   * @memberOf Stack
   * @param {string} key The key of the value to remove.
   * @returns {boolean} Returns `true` if the entry was removed, else `false`.
   */
  function stackDelete(key) {
    var data = this.__data__,
        result = data['delete'](key);

    this.size = data.size;
    return result;
  }

  /**
   * Gets the stack value for `key`.
   *
   * @private
   * @name get
   * @memberOf Stack
   * @param {string} key The key of the value to get.
   * @returns {*} Returns the entry value.
   */
  function stackGet(key) {
    return this.__data__.get(key);
  }

  /**
   * Checks if a stack value for `key` exists.
   *
   * @private
   * @name has
   * @memberOf Stack
   * @param {string} key The key of the entry to check.
   * @returns {boolean} Returns `true` if an entry for `key` exists, else `false`.
   */
  function stackHas(key) {
    return this.__data__.has(key);
  }

  /** Used as the size to enable large array optimizations. */
  var LARGE_ARRAY_SIZE = 200;

  /**
   * Sets the stack `key` to `value`.
   *
   * @private
   * @name set
   * @memberOf Stack
   * @param {string} key The key of the value to set.
   * @param {*} value The value to set.
   * @returns {Object} Returns the stack cache instance.
   */
  function stackSet(key, value) {
    var data = this.__data__;
    if (data instanceof ListCache) {
      var pairs = data.__data__;
      if (!Map$2 || (pairs.length < LARGE_ARRAY_SIZE - 1)) {
        pairs.push([key, value]);
        this.size = ++data.size;
        return this;
      }
      data = this.__data__ = new MapCache(pairs);
    }
    data.set(key, value);
    this.size = data.size;
    return this;
  }

  /**
   * Creates a stack cache object to store key-value pairs.
   *
   * @private
   * @constructor
   * @param {Array} [entries] The key-value pairs to cache.
   */
  function Stack(entries) {
    var data = this.__data__ = new ListCache(entries);
    this.size = data.size;
  }

  // Add methods to `Stack`.
  Stack.prototype.clear = stackClear;
  Stack.prototype['delete'] = stackDelete;
  Stack.prototype.get = stackGet;
  Stack.prototype.has = stackHas;
  Stack.prototype.set = stackSet;

  /**
   * The base implementation of `_.assign` without support for multiple sources
   * or `customizer` functions.
   *
   * @private
   * @param {Object} object The destination object.
   * @param {Object} source The source object.
   * @returns {Object} Returns `object`.
   */
  function baseAssign(object, source) {
    return object && copyObject(source, keys(source), object);
  }

  /**
   * The base implementation of `_.assignIn` without support for multiple sources
   * or `customizer` functions.
   *
   * @private
   * @param {Object} object The destination object.
   * @param {Object} source The source object.
   * @returns {Object} Returns `object`.
   */
  function baseAssignIn(object, source) {
    return object && copyObject(source, keysIn(source), object);
  }

  /** Detect free variable `exports`. */
  var freeExports = typeof exports == 'object' && exports && !exports.nodeType && exports;

  /** Detect free variable `module`. */
  var freeModule = freeExports && typeof module == 'object' && module && !module.nodeType && module;

  /** Detect the popular CommonJS extension `module.exports`. */
  var moduleExports = freeModule && freeModule.exports === freeExports;

  /** Built-in value references. */
  var Buffer = moduleExports ? root$1.Buffer : undefined,
      allocUnsafe = Buffer ? Buffer.allocUnsafe : undefined;

  /**
   * Creates a clone of  `buffer`.
   *
   * @private
   * @param {Buffer} buffer The buffer to clone.
   * @param {boolean} [isDeep] Specify a deep clone.
   * @returns {Buffer} Returns the cloned buffer.
   */
  function cloneBuffer(buffer, isDeep) {
    if (isDeep) {
      return buffer.slice();
    }
    var length = buffer.length,
        result = allocUnsafe ? allocUnsafe(length) : new buffer.constructor(length);

    buffer.copy(result);
    return result;
  }

  /**
   * A specialized version of `_.filter` for arrays without support for
   * iteratee shorthands.
   *
   * @private
   * @param {Array} [array] The array to iterate over.
   * @param {Function} predicate The function invoked per iteration.
   * @returns {Array} Returns the new filtered array.
   */
  function arrayFilter(array, predicate) {
    var index = -1,
        length = array == null ? 0 : array.length,
        resIndex = 0,
        result = [];

    while (++index < length) {
      var value = array[index];
      if (predicate(value, index, array)) {
        result[resIndex++] = value;
      }
    }
    return result;
  }

  /**
   * This method returns a new empty array.
   *
   * @static
   * @memberOf _
   * @since 4.13.0
   * @category Util
   * @returns {Array} Returns the new empty array.
   * @example
   *
   * var arrays = _.times(2, _.stubArray);
   *
   * console.log(arrays);
   * // => [[], []]
   *
   * console.log(arrays[0] === arrays[1]);
   * // => false
   */
  function stubArray() {
    return [];
  }

  /** Used for built-in method references. */
  var objectProto$3 = Object.prototype;

  /** Built-in value references. */
  var propertyIsEnumerable = objectProto$3.propertyIsEnumerable;

  /* Built-in method references for those with the same name as other `lodash` methods. */
  var nativeGetSymbols$1 = Object.getOwnPropertySymbols;

  /**
   * Creates an array of the own enumerable symbols of `object`.
   *
   * @private
   * @param {Object} object The object to query.
   * @returns {Array} Returns the array of symbols.
   */
  var getSymbols = !nativeGetSymbols$1 ? stubArray : function(object) {
    if (object == null) {
      return [];
    }
    object = Object(object);
    return arrayFilter(nativeGetSymbols$1(object), function(symbol) {
      return propertyIsEnumerable.call(object, symbol);
    });
  };

  var getSymbols$1 = getSymbols;

  /**
   * Copies own symbols of `source` to `object`.
   *
   * @private
   * @param {Object} source The object to copy symbols from.
   * @param {Object} [object={}] The object to copy symbols to.
   * @returns {Object} Returns `object`.
   */
  function copySymbols(source, object) {
    return copyObject(source, getSymbols$1(source), object);
  }

  /* Built-in method references for those with the same name as other `lodash` methods. */
  var nativeGetSymbols = Object.getOwnPropertySymbols;

  /**
   * Creates an array of the own and inherited enumerable symbols of `object`.
   *
   * @private
   * @param {Object} object The object to query.
   * @returns {Array} Returns the array of symbols.
   */
  var getSymbolsIn = !nativeGetSymbols ? stubArray : function(object) {
    var result = [];
    while (object) {
      arrayPush(result, getSymbols$1(object));
      object = getPrototype$1(object);
    }
    return result;
  };

  var getSymbolsIn$1 = getSymbolsIn;

  /**
   * Copies own and inherited symbols of `source` to `object`.
   *
   * @private
   * @param {Object} source The object to copy symbols from.
   * @param {Object} [object={}] The object to copy symbols to.
   * @returns {Object} Returns `object`.
   */
  function copySymbolsIn(source, object) {
    return copyObject(source, getSymbolsIn$1(source), object);
  }

  /**
   * The base implementation of `getAllKeys` and `getAllKeysIn` which uses
   * `keysFunc` and `symbolsFunc` to get the enumerable property names and
   * symbols of `object`.
   *
   * @private
   * @param {Object} object The object to query.
   * @param {Function} keysFunc The function to get the keys of `object`.
   * @param {Function} symbolsFunc The function to get the symbols of `object`.
   * @returns {Array} Returns the array of property names and symbols.
   */
  function baseGetAllKeys(object, keysFunc, symbolsFunc) {
    var result = keysFunc(object);
    return isArray$1(object) ? result : arrayPush(result, symbolsFunc(object));
  }

  /**
   * Creates an array of own enumerable property names and symbols of `object`.
   *
   * @private
   * @param {Object} object The object to query.
   * @returns {Array} Returns the array of property names and symbols.
   */
  function getAllKeys(object) {
    return baseGetAllKeys(object, keys, getSymbols$1);
  }

  /**
   * Creates an array of own and inherited enumerable property names and
   * symbols of `object`.
   *
   * @private
   * @param {Object} object The object to query.
   * @returns {Array} Returns the array of property names and symbols.
   */
  function getAllKeysIn(object) {
    return baseGetAllKeys(object, keysIn, getSymbolsIn$1);
  }

  /* Built-in method references that are verified to be native. */
  var DataView = getNative(root$1, 'DataView');

  var DataView$1 = DataView;

  /* Built-in method references that are verified to be native. */
  var Promise$1 = getNative(root$1, 'Promise');

  var Promise$2 = Promise$1;

  /* Built-in method references that are verified to be native. */
  var Set$1 = getNative(root$1, 'Set');

  var Set$2 = Set$1;

  /** `Object#toString` result references. */
  var mapTag$4 = '[object Map]',
      objectTag$2 = '[object Object]',
      promiseTag = '[object Promise]',
      setTag$4 = '[object Set]',
      weakMapTag$1 = '[object WeakMap]';

  var dataViewTag$3 = '[object DataView]';

  /** Used to detect maps, sets, and weakmaps. */
  var dataViewCtorString = toSource(DataView$1),
      mapCtorString = toSource(Map$2),
      promiseCtorString = toSource(Promise$2),
      setCtorString = toSource(Set$2),
      weakMapCtorString = toSource(WeakMap$1);

  /**
   * Gets the `toStringTag` of `value`.
   *
   * @private
   * @param {*} value The value to query.
   * @returns {string} Returns the `toStringTag`.
   */
  var getTag = baseGetTag;

  // Fallback for data views, maps, sets, and weak maps in IE 11 and promises in Node.js < 6.
  if ((DataView$1 && getTag(new DataView$1(new ArrayBuffer(1))) != dataViewTag$3) ||
      (Map$2 && getTag(new Map$2) != mapTag$4) ||
      (Promise$2 && getTag(Promise$2.resolve()) != promiseTag) ||
      (Set$2 && getTag(new Set$2) != setTag$4) ||
      (WeakMap$1 && getTag(new WeakMap$1) != weakMapTag$1)) {
    getTag = function(value) {
      var result = baseGetTag(value),
          Ctor = result == objectTag$2 ? value.constructor : undefined,
          ctorString = Ctor ? toSource(Ctor) : '';

      if (ctorString) {
        switch (ctorString) {
          case dataViewCtorString: return dataViewTag$3;
          case mapCtorString: return mapTag$4;
          case promiseCtorString: return promiseTag;
          case setCtorString: return setTag$4;
          case weakMapCtorString: return weakMapTag$1;
        }
      }
      return result;
    };
  }

  var getTag$1 = getTag;

  /** Used for built-in method references. */
  var objectProto$2 = Object.prototype;

  /** Used to check objects for own properties. */
  var hasOwnProperty$2 = objectProto$2.hasOwnProperty;

  /**
   * Initializes an array clone.
   *
   * @private
   * @param {Array} array The array to clone.
   * @returns {Array} Returns the initialized clone.
   */
  function initCloneArray(array) {
    var length = array.length,
        result = new array.constructor(length);

    // Add properties assigned by `RegExp#exec`.
    if (length && typeof array[0] == 'string' && hasOwnProperty$2.call(array, 'index')) {
      result.index = array.index;
      result.input = array.input;
    }
    return result;
  }

  /** Built-in value references. */
  var Uint8Array = root$1.Uint8Array;

  var Uint8Array$1 = Uint8Array;

  /**
   * Creates a clone of `arrayBuffer`.
   *
   * @private
   * @param {ArrayBuffer} arrayBuffer The array buffer to clone.
   * @returns {ArrayBuffer} Returns the cloned array buffer.
   */
  function cloneArrayBuffer(arrayBuffer) {
    var result = new arrayBuffer.constructor(arrayBuffer.byteLength);
    new Uint8Array$1(result).set(new Uint8Array$1(arrayBuffer));
    return result;
  }

  /**
   * Creates a clone of `dataView`.
   *
   * @private
   * @param {Object} dataView The data view to clone.
   * @param {boolean} [isDeep] Specify a deep clone.
   * @returns {Object} Returns the cloned data view.
   */
  function cloneDataView(dataView, isDeep) {
    var buffer = isDeep ? cloneArrayBuffer(dataView.buffer) : dataView.buffer;
    return new dataView.constructor(buffer, dataView.byteOffset, dataView.byteLength);
  }

  /** Used to match `RegExp` flags from their coerced string values. */
  var reFlags = /\w*$/;

  /**
   * Creates a clone of `regexp`.
   *
   * @private
   * @param {Object} regexp The regexp to clone.
   * @returns {Object} Returns the cloned regexp.
   */
  function cloneRegExp(regexp) {
    var result = new regexp.constructor(regexp.source, reFlags.exec(regexp));
    result.lastIndex = regexp.lastIndex;
    return result;
  }

  /** Used to convert symbols to primitives and strings. */
  var symbolProto$1 = Symbol$2 ? Symbol$2.prototype : undefined,
      symbolValueOf$1 = symbolProto$1 ? symbolProto$1.valueOf : undefined;

  /**
   * Creates a clone of the `symbol` object.
   *
   * @private
   * @param {Object} symbol The symbol object to clone.
   * @returns {Object} Returns the cloned symbol object.
   */
  function cloneSymbol(symbol) {
    return symbolValueOf$1 ? Object(symbolValueOf$1.call(symbol)) : {};
  }

  /**
   * Creates a clone of `typedArray`.
   *
   * @private
   * @param {Object} typedArray The typed array to clone.
   * @param {boolean} [isDeep] Specify a deep clone.
   * @returns {Object} Returns the cloned typed array.
   */
  function cloneTypedArray(typedArray, isDeep) {
    var buffer = isDeep ? cloneArrayBuffer(typedArray.buffer) : typedArray.buffer;
    return new typedArray.constructor(buffer, typedArray.byteOffset, typedArray.length);
  }

  /** `Object#toString` result references. */
  var boolTag$2 = '[object Boolean]',
      dateTag$2 = '[object Date]',
      mapTag$3 = '[object Map]',
      numberTag$2 = '[object Number]',
      regexpTag$2 = '[object RegExp]',
      setTag$3 = '[object Set]',
      stringTag$2 = '[object String]',
      symbolTag$2 = '[object Symbol]';

  var arrayBufferTag$2 = '[object ArrayBuffer]',
      dataViewTag$2 = '[object DataView]',
      float32Tag$1 = '[object Float32Array]',
      float64Tag$1 = '[object Float64Array]',
      int8Tag$1 = '[object Int8Array]',
      int16Tag$1 = '[object Int16Array]',
      int32Tag$1 = '[object Int32Array]',
      uint8Tag$1 = '[object Uint8Array]',
      uint8ClampedTag$1 = '[object Uint8ClampedArray]',
      uint16Tag$1 = '[object Uint16Array]',
      uint32Tag$1 = '[object Uint32Array]';

  /**
   * Initializes an object clone based on its `toStringTag`.
   *
   * **Note:** This function only supports cloning values with tags of
   * `Boolean`, `Date`, `Error`, `Map`, `Number`, `RegExp`, `Set`, or `String`.
   *
   * @private
   * @param {Object} object The object to clone.
   * @param {string} tag The `toStringTag` of the object to clone.
   * @param {boolean} [isDeep] Specify a deep clone.
   * @returns {Object} Returns the initialized clone.
   */
  function initCloneByTag(object, tag, isDeep) {
    var Ctor = object.constructor;
    switch (tag) {
      case arrayBufferTag$2:
        return cloneArrayBuffer(object);

      case boolTag$2:
      case dateTag$2:
        return new Ctor(+object);

      case dataViewTag$2:
        return cloneDataView(object, isDeep);

      case float32Tag$1: case float64Tag$1:
      case int8Tag$1: case int16Tag$1: case int32Tag$1:
      case uint8Tag$1: case uint8ClampedTag$1: case uint16Tag$1: case uint32Tag$1:
        return cloneTypedArray(object, isDeep);

      case mapTag$3:
        return new Ctor;

      case numberTag$2:
      case stringTag$2:
        return new Ctor(object);

      case regexpTag$2:
        return cloneRegExp(object);

      case setTag$3:
        return new Ctor;

      case symbolTag$2:
        return cloneSymbol(object);
    }
  }

  /**
   * Initializes an object clone.
   *
   * @private
   * @param {Object} object The object to clone.
   * @returns {Object} Returns the initialized clone.
   */
  function initCloneObject(object) {
    return (typeof object.constructor == 'function' && !isPrototype(object))
      ? baseCreate$1(getPrototype$1(object))
      : {};
  }

  /** `Object#toString` result references. */
  var mapTag$2 = '[object Map]';

  /**
   * The base implementation of `_.isMap` without Node.js optimizations.
   *
   * @private
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a map, else `false`.
   */
  function baseIsMap(value) {
    return isObjectLike(value) && getTag$1(value) == mapTag$2;
  }

  /* Node.js helper references. */
  var nodeIsMap = nodeUtil$1 && nodeUtil$1.isMap;

  /**
   * Checks if `value` is classified as a `Map` object.
   *
   * @static
   * @memberOf _
   * @since 4.3.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a map, else `false`.
   * @example
   *
   * _.isMap(new Map);
   * // => true
   *
   * _.isMap(new WeakMap);
   * // => false
   */
  var isMap = nodeIsMap ? baseUnary(nodeIsMap) : baseIsMap;

  var isMap$1 = isMap;

  /** `Object#toString` result references. */
  var setTag$2 = '[object Set]';

  /**
   * The base implementation of `_.isSet` without Node.js optimizations.
   *
   * @private
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a set, else `false`.
   */
  function baseIsSet(value) {
    return isObjectLike(value) && getTag$1(value) == setTag$2;
  }

  /* Node.js helper references. */
  var nodeIsSet = nodeUtil$1 && nodeUtil$1.isSet;

  /**
   * Checks if `value` is classified as a `Set` object.
   *
   * @static
   * @memberOf _
   * @since 4.3.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is a set, else `false`.
   * @example
   *
   * _.isSet(new Set);
   * // => true
   *
   * _.isSet(new WeakSet);
   * // => false
   */
  var isSet = nodeIsSet ? baseUnary(nodeIsSet) : baseIsSet;

  var isSet$1 = isSet;

  /** Used to compose bitmasks for cloning. */
  var CLONE_DEEP_FLAG = 1,
      CLONE_FLAT_FLAG = 2,
      CLONE_SYMBOLS_FLAG$1 = 4;

  /** `Object#toString` result references. */
  var argsTag$1 = '[object Arguments]',
      arrayTag$1 = '[object Array]',
      boolTag$1 = '[object Boolean]',
      dateTag$1 = '[object Date]',
      errorTag$1 = '[object Error]',
      funcTag = '[object Function]',
      genTag = '[object GeneratorFunction]',
      mapTag$1 = '[object Map]',
      numberTag$1 = '[object Number]',
      objectTag$1 = '[object Object]',
      regexpTag$1 = '[object RegExp]',
      setTag$1 = '[object Set]',
      stringTag$1 = '[object String]',
      symbolTag$1 = '[object Symbol]',
      weakMapTag = '[object WeakMap]';

  var arrayBufferTag$1 = '[object ArrayBuffer]',
      dataViewTag$1 = '[object DataView]',
      float32Tag = '[object Float32Array]',
      float64Tag = '[object Float64Array]',
      int8Tag = '[object Int8Array]',
      int16Tag = '[object Int16Array]',
      int32Tag = '[object Int32Array]',
      uint8Tag = '[object Uint8Array]',
      uint8ClampedTag = '[object Uint8ClampedArray]',
      uint16Tag = '[object Uint16Array]',
      uint32Tag = '[object Uint32Array]';

  /** Used to identify `toStringTag` values supported by `_.clone`. */
  var cloneableTags = {};
  cloneableTags[argsTag$1] = cloneableTags[arrayTag$1] =
  cloneableTags[arrayBufferTag$1] = cloneableTags[dataViewTag$1] =
  cloneableTags[boolTag$1] = cloneableTags[dateTag$1] =
  cloneableTags[float32Tag] = cloneableTags[float64Tag] =
  cloneableTags[int8Tag] = cloneableTags[int16Tag] =
  cloneableTags[int32Tag] = cloneableTags[mapTag$1] =
  cloneableTags[numberTag$1] = cloneableTags[objectTag$1] =
  cloneableTags[regexpTag$1] = cloneableTags[setTag$1] =
  cloneableTags[stringTag$1] = cloneableTags[symbolTag$1] =
  cloneableTags[uint8Tag] = cloneableTags[uint8ClampedTag] =
  cloneableTags[uint16Tag] = cloneableTags[uint32Tag] = true;
  cloneableTags[errorTag$1] = cloneableTags[funcTag] =
  cloneableTags[weakMapTag] = false;

  /**
   * The base implementation of `_.clone` and `_.cloneDeep` which tracks
   * traversed objects.
   *
   * @private
   * @param {*} value The value to clone.
   * @param {boolean} bitmask The bitmask flags.
   *  1 - Deep clone
   *  2 - Flatten inherited properties
   *  4 - Clone symbols
   * @param {Function} [customizer] The function to customize cloning.
   * @param {string} [key] The key of `value`.
   * @param {Object} [object] The parent object of `value`.
   * @param {Object} [stack] Tracks traversed objects and their clone counterparts.
   * @returns {*} Returns the cloned value.
   */
  function baseClone(value, bitmask, customizer, key, object, stack) {
    var result,
        isDeep = bitmask & CLONE_DEEP_FLAG,
        isFlat = bitmask & CLONE_FLAT_FLAG,
        isFull = bitmask & CLONE_SYMBOLS_FLAG$1;

    if (customizer) {
      result = object ? customizer(value, key, object, stack) : customizer(value);
    }
    if (result !== undefined) {
      return result;
    }
    if (!isObject(value)) {
      return value;
    }
    var isArr = isArray$1(value);
    if (isArr) {
      result = initCloneArray(value);
      if (!isDeep) {
        return copyArray(value, result);
      }
    } else {
      var tag = getTag$1(value),
          isFunc = tag == funcTag || tag == genTag;

      if (isBuffer$1(value)) {
        return cloneBuffer(value, isDeep);
      }
      if (tag == objectTag$1 || tag == argsTag$1 || (isFunc && !object)) {
        result = (isFlat || isFunc) ? {} : initCloneObject(value);
        if (!isDeep) {
          return isFlat
            ? copySymbolsIn(value, baseAssignIn(result, value))
            : copySymbols(value, baseAssign(result, value));
        }
      } else {
        if (!cloneableTags[tag]) {
          return object ? value : {};
        }
        result = initCloneByTag(value, tag, isDeep);
      }
    }
    // Check for circular references and return its corresponding clone.
    stack || (stack = new Stack);
    var stacked = stack.get(value);
    if (stacked) {
      return stacked;
    }
    stack.set(value, result);

    if (isSet$1(value)) {
      value.forEach(function(subValue) {
        result.add(baseClone(subValue, bitmask, customizer, subValue, value, stack));
      });
    } else if (isMap$1(value)) {
      value.forEach(function(subValue, key) {
        result.set(key, baseClone(subValue, bitmask, customizer, key, value, stack));
      });
    }

    var keysFunc = isFull
      ? (isFlat ? getAllKeysIn : getAllKeys)
      : (isFlat ? keysIn : keys);

    var props = isArr ? undefined : keysFunc(value);
    arrayEach(props || value, function(subValue, key) {
      if (props) {
        key = subValue;
        subValue = value[key];
      }
      // Recursively populate clone (susceptible to call stack limits).
      assignValue(result, key, baseClone(subValue, bitmask, customizer, key, value, stack));
    });
    return result;
  }

  /** Used to compose bitmasks for cloning. */
  var CLONE_SYMBOLS_FLAG = 4;

  /**
   * Creates a shallow clone of `value`.
   *
   * **Note:** This method is loosely based on the
   * [structured clone algorithm](https://mdn.io/Structured_clone_algorithm)
   * and supports cloning arrays, array buffers, booleans, date objects, maps,
   * numbers, `Object` objects, regexes, sets, strings, symbols, and typed
   * arrays. The own enumerable properties of `arguments` objects are cloned
   * as plain objects. An empty object is returned for uncloneable values such
   * as error objects, functions, DOM nodes, and WeakMaps.
   *
   * @static
   * @memberOf _
   * @since 0.1.0
   * @category Lang
   * @param {*} value The value to clone.
   * @returns {*} Returns the cloned value.
   * @see _.cloneDeep
   * @example
   *
   * var objects = [{ 'a': 1 }, { 'b': 2 }];
   *
   * var shallow = _.clone(objects);
   * console.log(shallow[0] === objects[0]);
   * // => true
   */
  function clone$1(value) {
    return baseClone(value, CLONE_SYMBOLS_FLAG);
  }

  /** Used to stand-in for `undefined` hash values. */
  var HASH_UNDEFINED = '__lodash_hash_undefined__';

  /**
   * Adds `value` to the array cache.
   *
   * @private
   * @name add
   * @memberOf SetCache
   * @alias push
   * @param {*} value The value to cache.
   * @returns {Object} Returns the cache instance.
   */
  function setCacheAdd(value) {
    this.__data__.set(value, HASH_UNDEFINED);
    return this;
  }

  /**
   * Checks if `value` is in the array cache.
   *
   * @private
   * @name has
   * @memberOf SetCache
   * @param {*} value The value to search for.
   * @returns {number} Returns `true` if `value` is found, else `false`.
   */
  function setCacheHas(value) {
    return this.__data__.has(value);
  }

  /**
   *
   * Creates an array cache object to store unique values.
   *
   * @private
   * @constructor
   * @param {Array} [values] The values to cache.
   */
  function SetCache(values) {
    var index = -1,
        length = values == null ? 0 : values.length;

    this.__data__ = new MapCache;
    while (++index < length) {
      this.add(values[index]);
    }
  }

  // Add methods to `SetCache`.
  SetCache.prototype.add = SetCache.prototype.push = setCacheAdd;
  SetCache.prototype.has = setCacheHas;

  /**
   * A specialized version of `_.some` for arrays without support for iteratee
   * shorthands.
   *
   * @private
   * @param {Array} [array] The array to iterate over.
   * @param {Function} predicate The function invoked per iteration.
   * @returns {boolean} Returns `true` if any element passes the predicate check,
   *  else `false`.
   */
  function arraySome(array, predicate) {
    var index = -1,
        length = array == null ? 0 : array.length;

    while (++index < length) {
      if (predicate(array[index], index, array)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Checks if a `cache` value for `key` exists.
   *
   * @private
   * @param {Object} cache The cache to query.
   * @param {string} key The key of the entry to check.
   * @returns {boolean} Returns `true` if an entry for `key` exists, else `false`.
   */
  function cacheHas(cache, key) {
    return cache.has(key);
  }

  /** Used to compose bitmasks for value comparisons. */
  var COMPARE_PARTIAL_FLAG$5 = 1,
      COMPARE_UNORDERED_FLAG$3 = 2;

  /**
   * A specialized version of `baseIsEqualDeep` for arrays with support for
   * partial deep comparisons.
   *
   * @private
   * @param {Array} array The array to compare.
   * @param {Array} other The other array to compare.
   * @param {number} bitmask The bitmask flags. See `baseIsEqual` for more details.
   * @param {Function} customizer The function to customize comparisons.
   * @param {Function} equalFunc The function to determine equivalents of values.
   * @param {Object} stack Tracks traversed `array` and `other` objects.
   * @returns {boolean} Returns `true` if the arrays are equivalent, else `false`.
   */
  function equalArrays(array, other, bitmask, customizer, equalFunc, stack) {
    var isPartial = bitmask & COMPARE_PARTIAL_FLAG$5,
        arrLength = array.length,
        othLength = other.length;

    if (arrLength != othLength && !(isPartial && othLength > arrLength)) {
      return false;
    }
    // Check that cyclic values are equal.
    var arrStacked = stack.get(array);
    var othStacked = stack.get(other);
    if (arrStacked && othStacked) {
      return arrStacked == other && othStacked == array;
    }
    var index = -1,
        result = true,
        seen = (bitmask & COMPARE_UNORDERED_FLAG$3) ? new SetCache : undefined;

    stack.set(array, other);
    stack.set(other, array);

    // Ignore non-index properties.
    while (++index < arrLength) {
      var arrValue = array[index],
          othValue = other[index];

      if (customizer) {
        var compared = isPartial
          ? customizer(othValue, arrValue, index, other, array, stack)
          : customizer(arrValue, othValue, index, array, other, stack);
      }
      if (compared !== undefined) {
        if (compared) {
          continue;
        }
        result = false;
        break;
      }
      // Recursively compare arrays (susceptible to call stack limits).
      if (seen) {
        if (!arraySome(other, function(othValue, othIndex) {
              if (!cacheHas(seen, othIndex) &&
                  (arrValue === othValue || equalFunc(arrValue, othValue, bitmask, customizer, stack))) {
                return seen.push(othIndex);
              }
            })) {
          result = false;
          break;
        }
      } else if (!(
            arrValue === othValue ||
              equalFunc(arrValue, othValue, bitmask, customizer, stack)
          )) {
        result = false;
        break;
      }
    }
    stack['delete'](array);
    stack['delete'](other);
    return result;
  }

  /**
   * Converts `map` to its key-value pairs.
   *
   * @private
   * @param {Object} map The map to convert.
   * @returns {Array} Returns the key-value pairs.
   */
  function mapToArray(map) {
    var index = -1,
        result = Array(map.size);

    map.forEach(function(value, key) {
      result[++index] = [key, value];
    });
    return result;
  }

  /**
   * Converts `set` to an array of its values.
   *
   * @private
   * @param {Object} set The set to convert.
   * @returns {Array} Returns the values.
   */
  function setToArray(set) {
    var index = -1,
        result = Array(set.size);

    set.forEach(function(value) {
      result[++index] = value;
    });
    return result;
  }

  /** Used to compose bitmasks for value comparisons. */
  var COMPARE_PARTIAL_FLAG$4 = 1,
      COMPARE_UNORDERED_FLAG$2 = 2;

  /** `Object#toString` result references. */
  var boolTag = '[object Boolean]',
      dateTag = '[object Date]',
      errorTag = '[object Error]',
      mapTag = '[object Map]',
      numberTag = '[object Number]',
      regexpTag = '[object RegExp]',
      setTag = '[object Set]',
      stringTag = '[object String]',
      symbolTag = '[object Symbol]';

  var arrayBufferTag = '[object ArrayBuffer]',
      dataViewTag = '[object DataView]';

  /** Used to convert symbols to primitives and strings. */
  var symbolProto = Symbol$2 ? Symbol$2.prototype : undefined,
      symbolValueOf = symbolProto ? symbolProto.valueOf : undefined;

  /**
   * A specialized version of `baseIsEqualDeep` for comparing objects of
   * the same `toStringTag`.
   *
   * **Note:** This function only supports comparing values with tags of
   * `Boolean`, `Date`, `Error`, `Number`, `RegExp`, or `String`.
   *
   * @private
   * @param {Object} object The object to compare.
   * @param {Object} other The other object to compare.
   * @param {string} tag The `toStringTag` of the objects to compare.
   * @param {number} bitmask The bitmask flags. See `baseIsEqual` for more details.
   * @param {Function} customizer The function to customize comparisons.
   * @param {Function} equalFunc The function to determine equivalents of values.
   * @param {Object} stack Tracks traversed `object` and `other` objects.
   * @returns {boolean} Returns `true` if the objects are equivalent, else `false`.
   */
  function equalByTag(object, other, tag, bitmask, customizer, equalFunc, stack) {
    switch (tag) {
      case dataViewTag:
        if ((object.byteLength != other.byteLength) ||
            (object.byteOffset != other.byteOffset)) {
          return false;
        }
        object = object.buffer;
        other = other.buffer;

      case arrayBufferTag:
        if ((object.byteLength != other.byteLength) ||
            !equalFunc(new Uint8Array$1(object), new Uint8Array$1(other))) {
          return false;
        }
        return true;

      case boolTag:
      case dateTag:
      case numberTag:
        // Coerce booleans to `1` or `0` and dates to milliseconds.
        // Invalid dates are coerced to `NaN`.
        return eq(+object, +other);

      case errorTag:
        return object.name == other.name && object.message == other.message;

      case regexpTag:
      case stringTag:
        // Coerce regexes to strings and treat strings, primitives and objects,
        // as equal. See http://www.ecma-international.org/ecma-262/7.0/#sec-regexp.prototype.tostring
        // for more details.
        return object == (other + '');

      case mapTag:
        var convert = mapToArray;

      case setTag:
        var isPartial = bitmask & COMPARE_PARTIAL_FLAG$4;
        convert || (convert = setToArray);

        if (object.size != other.size && !isPartial) {
          return false;
        }
        // Assume cyclic values are equal.
        var stacked = stack.get(object);
        if (stacked) {
          return stacked == other;
        }
        bitmask |= COMPARE_UNORDERED_FLAG$2;

        // Recursively compare objects (susceptible to call stack limits).
        stack.set(object, other);
        var result = equalArrays(convert(object), convert(other), bitmask, customizer, equalFunc, stack);
        stack['delete'](object);
        return result;

      case symbolTag:
        if (symbolValueOf) {
          return symbolValueOf.call(object) == symbolValueOf.call(other);
        }
    }
    return false;
  }

  /** Used to compose bitmasks for value comparisons. */
  var COMPARE_PARTIAL_FLAG$3 = 1;

  /** Used for built-in method references. */
  var objectProto$1 = Object.prototype;

  /** Used to check objects for own properties. */
  var hasOwnProperty$1 = objectProto$1.hasOwnProperty;

  /**
   * A specialized version of `baseIsEqualDeep` for objects with support for
   * partial deep comparisons.
   *
   * @private
   * @param {Object} object The object to compare.
   * @param {Object} other The other object to compare.
   * @param {number} bitmask The bitmask flags. See `baseIsEqual` for more details.
   * @param {Function} customizer The function to customize comparisons.
   * @param {Function} equalFunc The function to determine equivalents of values.
   * @param {Object} stack Tracks traversed `object` and `other` objects.
   * @returns {boolean} Returns `true` if the objects are equivalent, else `false`.
   */
  function equalObjects(object, other, bitmask, customizer, equalFunc, stack) {
    var isPartial = bitmask & COMPARE_PARTIAL_FLAG$3,
        objProps = getAllKeys(object),
        objLength = objProps.length,
        othProps = getAllKeys(other),
        othLength = othProps.length;

    if (objLength != othLength && !isPartial) {
      return false;
    }
    var index = objLength;
    while (index--) {
      var key = objProps[index];
      if (!(isPartial ? key in other : hasOwnProperty$1.call(other, key))) {
        return false;
      }
    }
    // Check that cyclic values are equal.
    var objStacked = stack.get(object);
    var othStacked = stack.get(other);
    if (objStacked && othStacked) {
      return objStacked == other && othStacked == object;
    }
    var result = true;
    stack.set(object, other);
    stack.set(other, object);

    var skipCtor = isPartial;
    while (++index < objLength) {
      key = objProps[index];
      var objValue = object[key],
          othValue = other[key];

      if (customizer) {
        var compared = isPartial
          ? customizer(othValue, objValue, key, other, object, stack)
          : customizer(objValue, othValue, key, object, other, stack);
      }
      // Recursively compare objects (susceptible to call stack limits).
      if (!(compared === undefined
            ? (objValue === othValue || equalFunc(objValue, othValue, bitmask, customizer, stack))
            : compared
          )) {
        result = false;
        break;
      }
      skipCtor || (skipCtor = key == 'constructor');
    }
    if (result && !skipCtor) {
      var objCtor = object.constructor,
          othCtor = other.constructor;

      // Non `Object` object instances with different constructors are not equal.
      if (objCtor != othCtor &&
          ('constructor' in object && 'constructor' in other) &&
          !(typeof objCtor == 'function' && objCtor instanceof objCtor &&
            typeof othCtor == 'function' && othCtor instanceof othCtor)) {
        result = false;
      }
    }
    stack['delete'](object);
    stack['delete'](other);
    return result;
  }

  /** Used to compose bitmasks for value comparisons. */
  var COMPARE_PARTIAL_FLAG$2 = 1;

  /** `Object#toString` result references. */
  var argsTag = '[object Arguments]',
      arrayTag = '[object Array]',
      objectTag = '[object Object]';

  /** Used for built-in method references. */
  var objectProto = Object.prototype;

  /** Used to check objects for own properties. */
  var hasOwnProperty = objectProto.hasOwnProperty;

  /**
   * A specialized version of `baseIsEqual` for arrays and objects which performs
   * deep comparisons and tracks traversed objects enabling objects with circular
   * references to be compared.
   *
   * @private
   * @param {Object} object The object to compare.
   * @param {Object} other The other object to compare.
   * @param {number} bitmask The bitmask flags. See `baseIsEqual` for more details.
   * @param {Function} customizer The function to customize comparisons.
   * @param {Function} equalFunc The function to determine equivalents of values.
   * @param {Object} [stack] Tracks traversed `object` and `other` objects.
   * @returns {boolean} Returns `true` if the objects are equivalent, else `false`.
   */
  function baseIsEqualDeep(object, other, bitmask, customizer, equalFunc, stack) {
    var objIsArr = isArray$1(object),
        othIsArr = isArray$1(other),
        objTag = objIsArr ? arrayTag : getTag$1(object),
        othTag = othIsArr ? arrayTag : getTag$1(other);

    objTag = objTag == argsTag ? objectTag : objTag;
    othTag = othTag == argsTag ? objectTag : othTag;

    var objIsObj = objTag == objectTag,
        othIsObj = othTag == objectTag,
        isSameTag = objTag == othTag;

    if (isSameTag && isBuffer$1(object)) {
      if (!isBuffer$1(other)) {
        return false;
      }
      objIsArr = true;
      objIsObj = false;
    }
    if (isSameTag && !objIsObj) {
      stack || (stack = new Stack);
      return (objIsArr || isTypedArray$1(object))
        ? equalArrays(object, other, bitmask, customizer, equalFunc, stack)
        : equalByTag(object, other, objTag, bitmask, customizer, equalFunc, stack);
    }
    if (!(bitmask & COMPARE_PARTIAL_FLAG$2)) {
      var objIsWrapped = objIsObj && hasOwnProperty.call(object, '__wrapped__'),
          othIsWrapped = othIsObj && hasOwnProperty.call(other, '__wrapped__');

      if (objIsWrapped || othIsWrapped) {
        var objUnwrapped = objIsWrapped ? object.value() : object,
            othUnwrapped = othIsWrapped ? other.value() : other;

        stack || (stack = new Stack);
        return equalFunc(objUnwrapped, othUnwrapped, bitmask, customizer, stack);
      }
    }
    if (!isSameTag) {
      return false;
    }
    stack || (stack = new Stack);
    return equalObjects(object, other, bitmask, customizer, equalFunc, stack);
  }

  /**
   * The base implementation of `_.isEqual` which supports partial comparisons
   * and tracks traversed objects.
   *
   * @private
   * @param {*} value The value to compare.
   * @param {*} other The other value to compare.
   * @param {boolean} bitmask The bitmask flags.
   *  1 - Unordered comparison
   *  2 - Partial comparison
   * @param {Function} [customizer] The function to customize comparisons.
   * @param {Object} [stack] Tracks traversed `value` and `other` objects.
   * @returns {boolean} Returns `true` if the values are equivalent, else `false`.
   */
  function baseIsEqual(value, other, bitmask, customizer, stack) {
    if (value === other) {
      return true;
    }
    if (value == null || other == null || (!isObjectLike(value) && !isObjectLike(other))) {
      return value !== value && other !== other;
    }
    return baseIsEqualDeep(value, other, bitmask, customizer, baseIsEqual, stack);
  }

  /** Used to compose bitmasks for value comparisons. */
  var COMPARE_PARTIAL_FLAG$1 = 1,
      COMPARE_UNORDERED_FLAG$1 = 2;

  /**
   * The base implementation of `_.isMatch` without support for iteratee shorthands.
   *
   * @private
   * @param {Object} object The object to inspect.
   * @param {Object} source The object of property values to match.
   * @param {Array} matchData The property names, values, and compare flags to match.
   * @param {Function} [customizer] The function to customize comparisons.
   * @returns {boolean} Returns `true` if `object` is a match, else `false`.
   */
  function baseIsMatch(object, source, matchData, customizer) {
    var index = matchData.length,
        length = index,
        noCustomizer = !customizer;

    if (object == null) {
      return !length;
    }
    object = Object(object);
    while (index--) {
      var data = matchData[index];
      if ((noCustomizer && data[2])
            ? data[1] !== object[data[0]]
            : !(data[0] in object)
          ) {
        return false;
      }
    }
    while (++index < length) {
      data = matchData[index];
      var key = data[0],
          objValue = object[key],
          srcValue = data[1];

      if (noCustomizer && data[2]) {
        if (objValue === undefined && !(key in object)) {
          return false;
        }
      } else {
        var stack = new Stack;
        if (customizer) {
          var result = customizer(objValue, srcValue, key, object, source, stack);
        }
        if (!(result === undefined
              ? baseIsEqual(srcValue, objValue, COMPARE_PARTIAL_FLAG$1 | COMPARE_UNORDERED_FLAG$1, customizer, stack)
              : result
            )) {
          return false;
        }
      }
    }
    return true;
  }

  /**
   * Checks if `value` is suitable for strict equality comparisons, i.e. `===`.
   *
   * @private
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` if suitable for strict
   *  equality comparisons, else `false`.
   */
  function isStrictComparable(value) {
    return value === value && !isObject(value);
  }

  /**
   * Gets the property names, values, and compare flags of `object`.
   *
   * @private
   * @param {Object} object The object to query.
   * @returns {Array} Returns the match data of `object`.
   */
  function getMatchData(object) {
    var result = keys(object),
        length = result.length;

    while (length--) {
      var key = result[length],
          value = object[key];

      result[length] = [key, value, isStrictComparable(value)];
    }
    return result;
  }

  /**
   * A specialized version of `matchesProperty` for source values suitable
   * for strict equality comparisons, i.e. `===`.
   *
   * @private
   * @param {string} key The key of the property to get.
   * @param {*} srcValue The value to match.
   * @returns {Function} Returns the new spec function.
   */
  function matchesStrictComparable(key, srcValue) {
    return function(object) {
      if (object == null) {
        return false;
      }
      return object[key] === srcValue &&
        (srcValue !== undefined || (key in Object(object)));
    };
  }

  /**
   * The base implementation of `_.matches` which doesn't clone `source`.
   *
   * @private
   * @param {Object} source The object of property values to match.
   * @returns {Function} Returns the new spec function.
   */
  function baseMatches(source) {
    var matchData = getMatchData(source);
    if (matchData.length == 1 && matchData[0][2]) {
      return matchesStrictComparable(matchData[0][0], matchData[0][1]);
    }
    return function(object) {
      return object === source || baseIsMatch(object, source, matchData);
    };
  }

  /**
   * The base implementation of `_.hasIn` without support for deep paths.
   *
   * @private
   * @param {Object} [object] The object to query.
   * @param {Array|string} key The key to check.
   * @returns {boolean} Returns `true` if `key` exists, else `false`.
   */
  function baseHasIn(object, key) {
    return object != null && key in Object(object);
  }

  /**
   * Checks if `path` exists on `object`.
   *
   * @private
   * @param {Object} object The object to query.
   * @param {Array|string} path The path to check.
   * @param {Function} hasFunc The function to check properties.
   * @returns {boolean} Returns `true` if `path` exists, else `false`.
   */
  function hasPath(object, path, hasFunc) {
    path = castPath(path, object);

    var index = -1,
        length = path.length,
        result = false;

    while (++index < length) {
      var key = toKey(path[index]);
      if (!(result = object != null && hasFunc(object, key))) {
        break;
      }
      object = object[key];
    }
    if (result || ++index != length) {
      return result;
    }
    length = object == null ? 0 : object.length;
    return !!length && isLength(length) && isIndex(key, length) &&
      (isArray$1(object) || isArguments$1(object));
  }

  /**
   * Checks if `path` is a direct or inherited property of `object`.
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Object
   * @param {Object} object The object to query.
   * @param {Array|string} path The path to check.
   * @returns {boolean} Returns `true` if `path` exists, else `false`.
   * @example
   *
   * var object = _.create({ 'a': _.create({ 'b': 2 }) });
   *
   * _.hasIn(object, 'a');
   * // => true
   *
   * _.hasIn(object, 'a.b');
   * // => true
   *
   * _.hasIn(object, ['a', 'b']);
   * // => true
   *
   * _.hasIn(object, 'b');
   * // => false
   */
  function hasIn(object, path) {
    return object != null && hasPath(object, path, baseHasIn);
  }

  /** Used to compose bitmasks for value comparisons. */
  var COMPARE_PARTIAL_FLAG = 1,
      COMPARE_UNORDERED_FLAG = 2;

  /**
   * The base implementation of `_.matchesProperty` which doesn't clone `srcValue`.
   *
   * @private
   * @param {string} path The path of the property to get.
   * @param {*} srcValue The value to match.
   * @returns {Function} Returns the new spec function.
   */
  function baseMatchesProperty(path, srcValue) {
    if (isKey(path) && isStrictComparable(srcValue)) {
      return matchesStrictComparable(toKey(path), srcValue);
    }
    return function(object) {
      var objValue = get(object, path);
      return (objValue === undefined && objValue === srcValue)
        ? hasIn(object, path)
        : baseIsEqual(srcValue, objValue, COMPARE_PARTIAL_FLAG | COMPARE_UNORDERED_FLAG);
    };
  }

  /**
   * The base implementation of `_.property` without support for deep paths.
   *
   * @private
   * @param {string} key The key of the property to get.
   * @returns {Function} Returns the new accessor function.
   */
  function baseProperty(key) {
    return function(object) {
      return object == null ? undefined : object[key];
    };
  }

  /**
   * A specialized version of `baseProperty` which supports deep paths.
   *
   * @private
   * @param {Array|string} path The path of the property to get.
   * @returns {Function} Returns the new accessor function.
   */
  function basePropertyDeep(path) {
    return function(object) {
      return baseGet(object, path);
    };
  }

  /**
   * Creates a function that returns the value at `path` of a given object.
   *
   * @static
   * @memberOf _
   * @since 2.4.0
   * @category Util
   * @param {Array|string} path The path of the property to get.
   * @returns {Function} Returns the new accessor function.
   * @example
   *
   * var objects = [
   *   { 'a': { 'b': 2 } },
   *   { 'a': { 'b': 1 } }
   * ];
   *
   * _.map(objects, _.property('a.b'));
   * // => [2, 1]
   *
   * _.map(_.sortBy(objects, _.property(['a', 'b'])), 'a.b');
   * // => [1, 2]
   */
  function property(path) {
    return isKey(path) ? baseProperty(toKey(path)) : basePropertyDeep(path);
  }

  /**
   * The base implementation of `_.iteratee`.
   *
   * @private
   * @param {*} [value=_.identity] The value to convert to an iteratee.
   * @returns {Function} Returns the iteratee.
   */
  function baseIteratee(value) {
    // Don't store the `typeof` result in a variable to avoid a JIT bug in Safari 9.
    // See https://bugs.webkit.org/show_bug.cgi?id=156034 for more details.
    if (typeof value == 'function') {
      return value;
    }
    if (value == null) {
      return identity;
    }
    if (typeof value == 'object') {
      return isArray$1(value)
        ? baseMatchesProperty(value[0], value[1])
        : baseMatches(value);
    }
    return property(value);
  }

  /**
   * Creates a base function for methods like `_.forIn` and `_.forOwn`.
   *
   * @private
   * @param {boolean} [fromRight] Specify iterating from right to left.
   * @returns {Function} Returns the new base function.
   */
  function createBaseFor(fromRight) {
    return function(object, iteratee, keysFunc) {
      var index = -1,
          iterable = Object(object),
          props = keysFunc(object),
          length = props.length;

      while (length--) {
        var key = props[fromRight ? length : ++index];
        if (iteratee(iterable[key], key, iterable) === false) {
          break;
        }
      }
      return object;
    };
  }

  /**
   * The base implementation of `baseForOwn` which iterates over `object`
   * properties returned by `keysFunc` and invokes `iteratee` for each property.
   * Iteratee functions may exit iteration early by explicitly returning `false`.
   *
   * @private
   * @param {Object} object The object to iterate over.
   * @param {Function} iteratee The function invoked per iteration.
   * @param {Function} keysFunc The function to get the keys of `object`.
   * @returns {Object} Returns `object`.
   */
  var baseFor = createBaseFor();

  var baseFor$1 = baseFor;

  /**
   * The base implementation of `_.forOwn` without support for iteratee shorthands.
   *
   * @private
   * @param {Object} object The object to iterate over.
   * @param {Function} iteratee The function invoked per iteration.
   * @returns {Object} Returns `object`.
   */
  function baseForOwn(object, iteratee) {
    return object && baseFor$1(object, iteratee, keys);
  }

  /**
   * Creates a `baseEach` or `baseEachRight` function.
   *
   * @private
   * @param {Function} eachFunc The function to iterate over a collection.
   * @param {boolean} [fromRight] Specify iterating from right to left.
   * @returns {Function} Returns the new base function.
   */
  function createBaseEach(eachFunc, fromRight) {
    return function(collection, iteratee) {
      if (collection == null) {
        return collection;
      }
      if (!isArrayLike(collection)) {
        return eachFunc(collection, iteratee);
      }
      var length = collection.length,
          index = fromRight ? length : -1,
          iterable = Object(collection);

      while ((fromRight ? index-- : ++index < length)) {
        if (iteratee(iterable[index], index, iterable) === false) {
          break;
        }
      }
      return collection;
    };
  }

  /**
   * The base implementation of `_.forEach` without support for iteratee shorthands.
   *
   * @private
   * @param {Array|Object} collection The collection to iterate over.
   * @param {Function} iteratee The function invoked per iteration.
   * @returns {Array|Object} Returns `collection`.
   */
  var baseEach = createBaseEach(baseForOwn);

  var baseEach$1 = baseEach;

  /**
   * This method is like `_.isArrayLike` except that it also checks if `value`
   * is an object.
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Lang
   * @param {*} value The value to check.
   * @returns {boolean} Returns `true` if `value` is an array-like object,
   *  else `false`.
   * @example
   *
   * _.isArrayLikeObject([1, 2, 3]);
   * // => true
   *
   * _.isArrayLikeObject(document.body.children);
   * // => true
   *
   * _.isArrayLikeObject('abc');
   * // => false
   *
   * _.isArrayLikeObject(_.noop);
   * // => false
   */
  function isArrayLikeObject(value) {
    return isObjectLike(value) && isArrayLike(value);
  }

  /**
   * This function is like `arrayIncludes` except that it accepts a comparator.
   *
   * @private
   * @param {Array} [array] The array to inspect.
   * @param {*} target The value to search for.
   * @param {Function} comparator The comparator invoked per element.
   * @returns {boolean} Returns `true` if `target` is found, else `false`.
   */
  function arrayIncludesWith(array, value, comparator) {
    var index = -1,
        length = array == null ? 0 : array.length;

    while (++index < length) {
      if (comparator(value, array[index])) {
        return true;
      }
    }
    return false;
  }

  /**
   * The base implementation of `_.map` without support for iteratee shorthands.
   *
   * @private
   * @param {Array|Object} collection The collection to iterate over.
   * @param {Function} iteratee The function invoked per iteration.
   * @returns {Array} Returns the new mapped array.
   */
  function baseMap(collection, iteratee) {
    var index = -1,
        result = isArrayLike(collection) ? Array(collection.length) : [];

    baseEach$1(collection, function(value, key, collection) {
      result[++index] = iteratee(value, key, collection);
    });
    return result;
  }

  /**
   * Creates an array of values by running each element in `collection` thru
   * `iteratee`. The iteratee is invoked with three arguments:
   * (value, index|key, collection).
   *
   * Many lodash methods are guarded to work as iteratees for methods like
   * `_.every`, `_.filter`, `_.map`, `_.mapValues`, `_.reject`, and `_.some`.
   *
   * The guarded methods are:
   * `ary`, `chunk`, `curry`, `curryRight`, `drop`, `dropRight`, `every`,
   * `fill`, `invert`, `parseInt`, `random`, `range`, `rangeRight`, `repeat`,
   * `sampleSize`, `slice`, `some`, `sortBy`, `split`, `take`, `takeRight`,
   * `template`, `trim`, `trimEnd`, `trimStart`, and `words`
   *
   * @static
   * @memberOf _
   * @since 0.1.0
   * @category Collection
   * @param {Array|Object} collection The collection to iterate over.
   * @param {Function} [iteratee=_.identity] The function invoked per iteration.
   * @returns {Array} Returns the new mapped array.
   * @example
   *
   * function square(n) {
   *   return n * n;
   * }
   *
   * _.map([4, 8], square);
   * // => [16, 64]
   *
   * _.map({ 'a': 4, 'b': 8 }, square);
   * // => [16, 64] (iteration order is not guaranteed)
   *
   * var users = [
   *   { 'user': 'barney' },
   *   { 'user': 'fred' }
   * ];
   *
   * // The `_.property` iteratee shorthand.
   * _.map(users, 'user');
   * // => ['barney', 'fred']
   */
  function map(collection, iteratee) {
    var func = isArray$1(collection) ? arrayMap : baseMap;
    return func(collection, baseIteratee(iteratee));
  }

  /**
   * The base implementation of `_.gt` which doesn't coerce arguments.
   *
   * @private
   * @param {*} value The value to compare.
   * @param {*} other The other value to compare.
   * @returns {boolean} Returns `true` if `value` is greater than `other`,
   *  else `false`.
   */
  function baseGt(value, other) {
    return value > other;
  }

  /* Built-in method references for those with the same name as other `lodash` methods. */
  var nativeMin = Math.min;

  /**
   * The base implementation of methods like `_.intersection`, without support
   * for iteratee shorthands, that accepts an array of arrays to inspect.
   *
   * @private
   * @param {Array} arrays The arrays to inspect.
   * @param {Function} [iteratee] The iteratee invoked per element.
   * @param {Function} [comparator] The comparator invoked per element.
   * @returns {Array} Returns the new array of shared values.
   */
  function baseIntersection(arrays, iteratee, comparator) {
    var includes = comparator ? arrayIncludesWith : arrayIncludes,
        length = arrays[0].length,
        othLength = arrays.length,
        othIndex = othLength,
        caches = Array(othLength),
        maxLength = Infinity,
        result = [];

    while (othIndex--) {
      var array = arrays[othIndex];
      if (othIndex && iteratee) {
        array = arrayMap(array, baseUnary(iteratee));
      }
      maxLength = nativeMin(array.length, maxLength);
      caches[othIndex] = !comparator && (iteratee || (length >= 120 && array.length >= 120))
        ? new SetCache(othIndex && array)
        : undefined;
    }
    array = arrays[0];

    var index = -1,
        seen = caches[0];

    outer:
    while (++index < length && result.length < maxLength) {
      var value = array[index],
          computed = iteratee ? iteratee(value) : value;

      value = (comparator || value !== 0) ? value : 0;
      if (!(seen
            ? cacheHas(seen, computed)
            : includes(result, computed, comparator)
          )) {
        othIndex = othLength;
        while (--othIndex) {
          var cache = caches[othIndex];
          if (!(cache
                ? cacheHas(cache, computed)
                : includes(arrays[othIndex], computed, comparator))
              ) {
            continue outer;
          }
        }
        if (seen) {
          seen.push(computed);
        }
        result.push(value);
      }
    }
    return result;
  }

  /**
   * Casts `value` to an empty array if it's not an array like object.
   *
   * @private
   * @param {*} value The value to inspect.
   * @returns {Array|Object} Returns the cast array-like object.
   */
  function castArrayLikeObject(value) {
    return isArrayLikeObject(value) ? value : [];
  }

  /**
   * Creates an array of unique values that are included in all given arrays
   * using [`SameValueZero`](http://ecma-international.org/ecma-262/7.0/#sec-samevaluezero)
   * for equality comparisons. The order and references of result values are
   * determined by the first array.
   *
   * @static
   * @memberOf _
   * @since 0.1.0
   * @category Array
   * @param {...Array} [arrays] The arrays to inspect.
   * @returns {Array} Returns the new array of intersecting values.
   * @example
   *
   * _.intersection([2, 1], [2, 3]);
   * // => [2]
   */
  var intersection = baseRest(function(arrays) {
    var mapped = arrayMap(arrays, castArrayLikeObject);
    return (mapped.length && mapped[0] === arrays[0])
      ? baseIntersection(mapped)
      : [];
  });

  var _intersection = intersection;

  /**
   * The base implementation of `_.lt` which doesn't coerce arguments.
   *
   * @private
   * @param {*} value The value to compare.
   * @param {*} other The other value to compare.
   * @returns {boolean} Returns `true` if `value` is less than `other`,
   *  else `false`.
   */
  function baseLt(value, other) {
    return value < other;
  }

  /**
   * Creates an object with the same keys as `object` and values generated
   * by running each own enumerable string keyed property of `object` thru
   * `iteratee`. The iteratee is invoked with three arguments:
   * (value, key, object).
   *
   * @static
   * @memberOf _
   * @since 2.4.0
   * @category Object
   * @param {Object} object The object to iterate over.
   * @param {Function} [iteratee=_.identity] The function invoked per iteration.
   * @returns {Object} Returns the new mapped object.
   * @see _.mapKeys
   * @example
   *
   * var users = {
   *   'fred':    { 'user': 'fred',    'age': 40 },
   *   'pebbles': { 'user': 'pebbles', 'age': 1 }
   * };
   *
   * _.mapValues(users, function(o) { return o.age; });
   * // => { 'fred': 40, 'pebbles': 1 } (iteration order is not guaranteed)
   *
   * // The `_.property` iteratee shorthand.
   * _.mapValues(users, 'age');
   * // => { 'fred': 40, 'pebbles': 1 } (iteration order is not guaranteed)
   */
  function mapValues(object, iteratee) {
    var result = {};
    iteratee = baseIteratee(iteratee);

    baseForOwn(object, function(value, key, object) {
      baseAssignValue(result, key, iteratee(value, key, object));
    });
    return result;
  }

  /**
   * The base implementation of methods like `_.max` and `_.min` which accepts a
   * `comparator` to determine the extremum value.
   *
   * @private
   * @param {Array} array The array to iterate over.
   * @param {Function} iteratee The iteratee invoked per iteration.
   * @param {Function} comparator The comparator used to compare values.
   * @returns {*} Returns the extremum value.
   */
  function baseExtremum(array, iteratee, comparator) {
    var index = -1,
        length = array.length;

    while (++index < length) {
      var value = array[index],
          current = iteratee(value);

      if (current != null && (computed === undefined
            ? (current === current && !isSymbol(current))
            : comparator(current, computed)
          )) {
        var computed = current,
            result = value;
      }
    }
    return result;
  }

  /**
   * This method is like `_.max` except that it accepts `iteratee` which is
   * invoked for each element in `array` to generate the criterion by which
   * the value is ranked. The iteratee is invoked with one argument: (value).
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Math
   * @param {Array} array The array to iterate over.
   * @param {Function} [iteratee=_.identity] The iteratee invoked per element.
   * @returns {*} Returns the maximum value.
   * @example
   *
   * var objects = [{ 'n': 1 }, { 'n': 2 }];
   *
   * _.maxBy(objects, function(o) { return o.n; });
   * // => { 'n': 2 }
   *
   * // The `_.property` iteratee shorthand.
   * _.maxBy(objects, 'n');
   * // => { 'n': 2 }
   */
  function maxBy(array, iteratee) {
    return (array && array.length)
      ? baseExtremum(array, baseIteratee(iteratee), baseGt)
      : undefined;
  }

  /**
   * The base implementation of `_.sum` and `_.sumBy` without support for
   * iteratee shorthands.
   *
   * @private
   * @param {Array} array The array to iterate over.
   * @param {Function} iteratee The function invoked per iteration.
   * @returns {number} Returns the sum.
   */
  function baseSum(array, iteratee) {
    var result,
        index = -1,
        length = array.length;

    while (++index < length) {
      var current = iteratee(array[index]);
      if (current !== undefined) {
        result = result === undefined ? current : (result + current);
      }
    }
    return result;
  }

  /** Used as references for various `Number` constants. */
  var NAN = 0 / 0;

  /**
   * The base implementation of `_.mean` and `_.meanBy` without support for
   * iteratee shorthands.
   *
   * @private
   * @param {Array} array The array to iterate over.
   * @param {Function} iteratee The function invoked per iteration.
   * @returns {number} Returns the mean.
   */
  function baseMean(array, iteratee) {
    var length = array == null ? 0 : array.length;
    return length ? (baseSum(array, iteratee) / length) : NAN;
  }

  /**
   * This method is like `_.mean` except that it accepts `iteratee` which is
   * invoked for each element in `array` to generate the value to be averaged.
   * The iteratee is invoked with one argument: (value).
   *
   * @static
   * @memberOf _
   * @since 4.7.0
   * @category Math
   * @param {Array} array The array to iterate over.
   * @param {Function} [iteratee=_.identity] The iteratee invoked per element.
   * @returns {number} Returns the mean.
   * @example
   *
   * var objects = [{ 'n': 4 }, { 'n': 2 }, { 'n': 8 }, { 'n': 6 }];
   *
   * _.meanBy(objects, function(o) { return o.n; });
   * // => 5
   *
   * // The `_.property` iteratee shorthand.
   * _.meanBy(objects, 'n');
   * // => 5
   */
  function meanBy(array, iteratee) {
    return baseMean(array, baseIteratee(iteratee));
  }

  /**
   * This method is like `_.min` except that it accepts `iteratee` which is
   * invoked for each element in `array` to generate the criterion by which
   * the value is ranked. The iteratee is invoked with one argument: (value).
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Math
   * @param {Array} array The array to iterate over.
   * @param {Function} [iteratee=_.identity] The iteratee invoked per element.
   * @returns {*} Returns the minimum value.
   * @example
   *
   * var objects = [{ 'n': 1 }, { 'n': 2 }];
   *
   * _.minBy(objects, function(o) { return o.n; });
   * // => { 'n': 1 }
   *
   * // The `_.property` iteratee shorthand.
   * _.minBy(objects, 'n');
   * // => { 'n': 1 }
   */
  function minBy(array, iteratee) {
    return (array && array.length)
      ? baseExtremum(array, baseIteratee(iteratee), baseLt)
      : undefined;
  }

  /**
   * The base implementation of `_.sortBy` which uses `comparer` to define the
   * sort order of `array` and replaces criteria objects with their corresponding
   * values.
   *
   * @private
   * @param {Array} array The array to sort.
   * @param {Function} comparer The function to define sort order.
   * @returns {Array} Returns `array`.
   */
  function baseSortBy(array, comparer) {
    var length = array.length;

    array.sort(comparer);
    while (length--) {
      array[length] = array[length].value;
    }
    return array;
  }

  /**
   * Compares values to sort them in ascending order.
   *
   * @private
   * @param {*} value The value to compare.
   * @param {*} other The other value to compare.
   * @returns {number} Returns the sort order indicator for `value`.
   */
  function compareAscending(value, other) {
    if (value !== other) {
      var valIsDefined = value !== undefined,
          valIsNull = value === null,
          valIsReflexive = value === value,
          valIsSymbol = isSymbol(value);

      var othIsDefined = other !== undefined,
          othIsNull = other === null,
          othIsReflexive = other === other,
          othIsSymbol = isSymbol(other);

      if ((!othIsNull && !othIsSymbol && !valIsSymbol && value > other) ||
          (valIsSymbol && othIsDefined && othIsReflexive && !othIsNull && !othIsSymbol) ||
          (valIsNull && othIsDefined && othIsReflexive) ||
          (!valIsDefined && othIsReflexive) ||
          !valIsReflexive) {
        return 1;
      }
      if ((!valIsNull && !valIsSymbol && !othIsSymbol && value < other) ||
          (othIsSymbol && valIsDefined && valIsReflexive && !valIsNull && !valIsSymbol) ||
          (othIsNull && valIsDefined && valIsReflexive) ||
          (!othIsDefined && valIsReflexive) ||
          !othIsReflexive) {
        return -1;
      }
    }
    return 0;
  }

  /**
   * Used by `_.orderBy` to compare multiple properties of a value to another
   * and stable sort them.
   *
   * If `orders` is unspecified, all values are sorted in ascending order. Otherwise,
   * specify an order of "desc" for descending or "asc" for ascending sort order
   * of corresponding values.
   *
   * @private
   * @param {Object} object The object to compare.
   * @param {Object} other The other object to compare.
   * @param {boolean[]|string[]} orders The order to sort by for each property.
   * @returns {number} Returns the sort order indicator for `object`.
   */
  function compareMultiple(object, other, orders) {
    var index = -1,
        objCriteria = object.criteria,
        othCriteria = other.criteria,
        length = objCriteria.length,
        ordersLength = orders.length;

    while (++index < length) {
      var result = compareAscending(objCriteria[index], othCriteria[index]);
      if (result) {
        if (index >= ordersLength) {
          return result;
        }
        var order = orders[index];
        return result * (order == 'desc' ? -1 : 1);
      }
    }
    // Fixes an `Array#sort` bug in the JS engine embedded in Adobe applications
    // that causes it, under certain circumstances, to provide the same value for
    // `object` and `other`. See https://github.com/jashkenas/underscore/pull/1247
    // for more details.
    //
    // This also ensures a stable sort in V8 and other engines.
    // See https://bugs.chromium.org/p/v8/issues/detail?id=90 for more details.
    return object.index - other.index;
  }

  /**
   * The base implementation of `_.orderBy` without param guards.
   *
   * @private
   * @param {Array|Object} collection The collection to iterate over.
   * @param {Function[]|Object[]|string[]} iteratees The iteratees to sort by.
   * @param {string[]} orders The sort orders of `iteratees`.
   * @returns {Array} Returns the new sorted array.
   */
  function baseOrderBy(collection, iteratees, orders) {
    if (iteratees.length) {
      iteratees = arrayMap(iteratees, function(iteratee) {
        if (isArray$1(iteratee)) {
          return function(value) {
            return baseGet(value, iteratee.length === 1 ? iteratee[0] : iteratee);
          }
        }
        return iteratee;
      });
    } else {
      iteratees = [identity];
    }

    var index = -1;
    iteratees = arrayMap(iteratees, baseUnary(baseIteratee));

    var result = baseMap(collection, function(value, key, collection) {
      var criteria = arrayMap(iteratees, function(iteratee) {
        return iteratee(value);
      });
      return { 'criteria': criteria, 'index': ++index, 'value': value };
    });

    return baseSortBy(result, function(object, other) {
      return compareMultiple(object, other, orders);
    });
  }

  /**
   * This method is like `_.sortBy` except that it allows specifying the sort
   * orders of the iteratees to sort by. If `orders` is unspecified, all values
   * are sorted in ascending order. Otherwise, specify an order of "desc" for
   * descending or "asc" for ascending sort order of corresponding values.
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Collection
   * @param {Array|Object} collection The collection to iterate over.
   * @param {Array[]|Function[]|Object[]|string[]} [iteratees=[_.identity]]
   *  The iteratees to sort by.
   * @param {string[]} [orders] The sort orders of `iteratees`.
   * @param- {Object} [guard] Enables use as an iteratee for methods like `_.reduce`.
   * @returns {Array} Returns the new sorted array.
   * @example
   *
   * var users = [
   *   { 'user': 'fred',   'age': 48 },
   *   { 'user': 'barney', 'age': 34 },
   *   { 'user': 'fred',   'age': 40 },
   *   { 'user': 'barney', 'age': 36 }
   * ];
   *
   * // Sort by `user` in ascending order and by `age` in descending order.
   * _.orderBy(users, ['user', 'age'], ['asc', 'desc']);
   * // => objects for [['barney', 36], ['barney', 34], ['fred', 48], ['fred', 40]]
   */
  function orderBy(collection, iteratees, orders, guard) {
    if (collection == null) {
      return [];
    }
    if (!isArray$1(iteratees)) {
      iteratees = iteratees == null ? [] : [iteratees];
    }
    orders = guard ? undefined : orders;
    if (!isArray$1(orders)) {
      orders = orders == null ? [] : [orders];
    }
    return baseOrderBy(collection, iteratees, orders);
  }

  /**
   * This method is like `_.sum` except that it accepts `iteratee` which is
   * invoked for each element in `array` to generate the value to be summed.
   * The iteratee is invoked with one argument: (value).
   *
   * @static
   * @memberOf _
   * @since 4.0.0
   * @category Math
   * @param {Array} array The array to iterate over.
   * @param {Function} [iteratee=_.identity] The iteratee invoked per element.
   * @returns {number} Returns the sum.
   * @example
   *
   * var objects = [{ 'n': 4 }, { 'n': 2 }, { 'n': 8 }, { 'n': 6 }];
   *
   * _.sumBy(objects, function(o) { return o.n; });
   * // => 20
   *
   * // The `_.property` iteratee shorthand.
   * _.sumBy(objects, 'n');
   * // => 20
   */
  function sumBy(array, iteratee) {
    return (array && array.length)
      ? baseSum(array, baseIteratee(iteratee))
      : 0;
  }

  function getDefaultExportFromCjs (x) {
  	return x && x.__esModule && Object.prototype.hasOwnProperty.call(x, 'default') ? x['default'] : x;
  }

  /* FastBitSet.js : a fast bit set implementation in JavaScript.
   * (c) the authors
   * Licensed under the Apache License, Version 2.0.
   *
   * Speed-optimized BitSet implementation for modern browsers and JavaScript engines.
   *
   * A BitSet is an ideal data structure to implement a Set when values being stored are
   * reasonably small integers. It can be orders of magnitude faster than a generic set implementation.
   * The FastBitSet implementation optimizes for speed, leveraging commonly available features
   * like typed arrays.
   *
   * Simple usage :
   *  // const FastBitSet = require("fastbitset");// if you use node
   *  const b = new FastBitSet();// initially empty
   *  b.add(1);// add the value "1"
   *  b.has(1); // check that the value is present! (will return true)
   *  b.add(2);
   *  console.log(""+b);// should display {1,2}
   *  b.add(10);
   *  b.array(); // would return [1,2,10]
   *
   *  let c = new FastBitSet([1,2,3,10]); // create bitset initialized with values 1,2,3,10
   *  c.difference(b); // from c, remove elements that are in b (modifies c)
   *  c.difference2(b); // from c, remove elements that are in b (modifies b)
   *  c.change(b); // c will contain elements that are in b or in c, but not both
   *  const su = c.union_size(b);// compute the size of the union (bitsets are unchanged)
   *  c.union(b); // c will contain all elements that are in c and b
   *  const s1 = c.intersection_size(b);// compute the size of the intersection (bitsets are unchanged)
   *  c.intersection(b); // c will only contain elements that are in both c and b
   *  c = b.clone(); // create a (deep) copy of b and assign it to c.
   *  c.equals(b); // check whether c and b are equal
   *
   *   See README.md file for a more complete description.
   *
   * You can install the library under node with the command line
   *   npm install fastbitset
   */

  // you can provide an iterable
  function FastBitSet(iterable) {
    this.words = [];

    if (iterable) {
      if (Symbol && Symbol.iterator && iterable[Symbol.iterator] !== undefined) {
        const iterator = iterable[Symbol.iterator]();
        let current = iterator.next();
        while (!current.done) {
          this.add(current.value);
          current = iterator.next();
        }
      } else {
        for (let i = 0; i < iterable.length; i++) {
          this.add(iterable[i]);
        }
      }
    }
  }

  // Creates a bitmap from words
  FastBitSet.fromWords = function (words) {
    const bitSet = Object.create(FastBitSet.prototype);
    bitSet.words = words;
    return bitSet;
  };

  // Add the value (Set the bit at index to true)
  FastBitSet.prototype.add = function (index) {
    this.resize(index);
    this.words[index >>> 5] |= 1 << index;
  };

  // If the value was not in the set, add it, otherwise remove it (flip bit at index)
  FastBitSet.prototype.flip = function (index) {
    this.resize(index);
    this.words[index >>> 5] ^= 1 << index;
  };

  // Remove all values, reset memory usage
  FastBitSet.prototype.clear = function () {
    this.words.length = 0;
  };

  // Set the bit at index to false
  FastBitSet.prototype.remove = function (index) {
    this.resize(index);
    this.words[index >>> 5] &= ~(1 << index);
  };

  // Return true if no bit is set
  FastBitSet.prototype.isEmpty = function (index) {
    const c = this.words.length;
    for (let i = 0; i < c; i++) {
      if (this.words[i] !== 0) return false;
    }
    return true;
  };

  // Is the value contained in the set? Is the bit at index true or false? Returns a boolean
  FastBitSet.prototype.has = function (index) {
    return (this.words[index >>> 5] & (1 << index)) !== 0;
  };

  // Tries to add the value (Set the bit at index to true), return 1 if the
  // value was added, return 0 if the value was already present
  FastBitSet.prototype.checkedAdd = function (index) {
    this.resize(index);
    const word = this.words[index >>> 5];
    const newword = word | (1 << index);
    this.words[index >>> 5] = newword;
    return (newword ^ word) >>> index;
  };

  // Reduce the memory usage to a minimum
  FastBitSet.prototype.trim = function (index) {
    let nl = this.words.length;
    while (nl > 0 && this.words[nl - 1] === 0) {
      nl--;
    }
    this.words.length = nl;
  };

  // Resize the bitset so that we can write a value at index
  FastBitSet.prototype.resize = function (index) {
    const count = (index + 32) >>> 5; // just what is needed
    for (let i = this.words.length; i < count; i++) this.words[i] = 0;
  };

  // fast function to compute the Hamming weight of a 32-bit unsigned integer
  FastBitSet.prototype.hammingWeight = function (v) {
    v -= (v >>> 1) & 0x55555555; // works with signed or unsigned shifts
    v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
    return (((v + (v >>> 4)) & 0xf0f0f0f) * 0x1010101) >>> 24;
  };

  // fast function to compute the Hamming weight of four 32-bit unsigned integers
  FastBitSet.prototype.hammingWeight4 = function (v1, v2, v3, v4) {
    v1 -= (v1 >>> 1) & 0x55555555; // works with signed or unsigned shifts
    v2 -= (v2 >>> 1) & 0x55555555; // works with signed or unsigned shifts
    v3 -= (v3 >>> 1) & 0x55555555; // works with signed or unsigned shifts
    v4 -= (v4 >>> 1) & 0x55555555; // works with signed or unsigned shifts

    v1 = (v1 & 0x33333333) + ((v1 >>> 2) & 0x33333333);
    v2 = (v2 & 0x33333333) + ((v2 >>> 2) & 0x33333333);
    v3 = (v3 & 0x33333333) + ((v3 >>> 2) & 0x33333333);
    v4 = (v4 & 0x33333333) + ((v4 >>> 2) & 0x33333333);

    v1 = (v1 + (v1 >>> 4)) & 0xf0f0f0f;
    v2 = (v2 + (v2 >>> 4)) & 0xf0f0f0f;
    v3 = (v3 + (v3 >>> 4)) & 0xf0f0f0f;
    v4 = (v4 + (v4 >>> 4)) & 0xf0f0f0f;
    return ((v1 + v2 + v3 + v4) * 0x1010101) >>> 24;
  };

  // How many values stored in the set? How many set bits?
  FastBitSet.prototype.size = function () {
    let answer = 0;
    const c = this.words.length;
    const w = this.words;
    for (let i = 0; i < c; i++) {
      answer += this.hammingWeight(w[i]);
    }
    return answer;
  };

  // Return an array with the set bit locations (values)
  FastBitSet.prototype.array = function () {
    const answer = new Array(this.size());
    let pos = 0 | 0;
    const c = this.words.length;
    for (let k = 0; k < c; ++k) {
      let w = this.words[k];
      while (w != 0) {
        const t = w & -w;
        answer[pos++] = (k << 5) + this.hammingWeight((t - 1) | 0);
        w ^= t;
      }
    }
    return answer;
  };

  // Return an array with the set bit locations (values)
  FastBitSet.prototype.forEach = function (fnc) {
    const c = this.words.length;
    for (let k = 0; k < c; ++k) {
      let w = this.words[k];
      while (w != 0) {
        const t = w & -w;
        fnc((k << 5) + this.hammingWeight((t - 1) | 0));
        w ^= t;
      }
    }
  };

  // Returns an iterator of set bit locations (values)
  FastBitSet.prototype[Symbol.iterator] = function () {
    const c = this.words.length;
    let k = 0;
    let w = this.words[k];
    let hw = this.hammingWeight;
    let words = this.words;
    return {
      [Symbol.iterator]() {
        return this;
      },
      next() {
        while (k < c) {
          if (w !== 0) {
            const t = w & -w;
            const value = (k << 5) + hw((t - 1) | 0);
            w ^= t;
            return { done: false, value };
          } else {
            k++;
            if (k < c) {
              w = words[k];
            }
          }
        }
        return { done: true, value: undefined };
      },
    };
  };

  // Creates a copy of this bitmap
  FastBitSet.prototype.clone = function () {
    const clone = Object.create(FastBitSet.prototype);
    clone.words = this.words.slice();
    return clone;
  };

  // Check if this bitset intersects with another one,
  // no bitmap is modified
  FastBitSet.prototype.intersects = function (otherbitmap) {
    const newcount = Math.min(this.words.length, otherbitmap.words.length);
    for (let k = 0 | 0; k < newcount; ++k) {
      if ((this.words[k] & otherbitmap.words[k]) !== 0) return true;
    }
    return false;
  };

  // Computes the intersection between this bitset and another one,
  // the current bitmap is modified  (and returned by the function)
  FastBitSet.prototype.intersection = function (otherbitmap) {
    const newcount = Math.min(this.words.length, otherbitmap.words.length);
    let k = 0 | 0;
    for (; k + 7 < newcount; k += 8) {
      this.words[k] &= otherbitmap.words[k];
      this.words[k + 1] &= otherbitmap.words[k + 1];
      this.words[k + 2] &= otherbitmap.words[k + 2];
      this.words[k + 3] &= otherbitmap.words[k + 3];
      this.words[k + 4] &= otherbitmap.words[k + 4];
      this.words[k + 5] &= otherbitmap.words[k + 5];
      this.words[k + 6] &= otherbitmap.words[k + 6];
      this.words[k + 7] &= otherbitmap.words[k + 7];
    }
    for (; k < newcount; ++k) {
      this.words[k] &= otherbitmap.words[k];
    }
    const c = this.words.length;
    for (k = newcount; k < c; ++k) {
      this.words[k] = 0;
    }
    return this;
  };

  // Computes the size of the intersection between this bitset and another one
  FastBitSet.prototype.intersection_size = function (otherbitmap) {
    const newcount = Math.min(this.words.length, otherbitmap.words.length);
    let answer = 0 | 0;
    for (let k = 0 | 0; k < newcount; ++k) {
      answer += this.hammingWeight(this.words[k] & otherbitmap.words[k]);
    }

    return answer;
  };

  // Computes the intersection between this bitset and another one,
  // a new bitmap is generated
  FastBitSet.prototype.new_intersection = function (otherbitmap) {
    const answer = Object.create(FastBitSet.prototype);
    const count = Math.min(this.words.length, otherbitmap.words.length);
    answer.words = new Array(count);
    let k = 0 | 0;
    for (; k + 7 < count; k += 8) {
      answer.words[k] = this.words[k] & otherbitmap.words[k];
      answer.words[k + 1] = this.words[k + 1] & otherbitmap.words[k + 1];
      answer.words[k + 2] = this.words[k + 2] & otherbitmap.words[k + 2];
      answer.words[k + 3] = this.words[k + 3] & otherbitmap.words[k + 3];
      answer.words[k + 4] = this.words[k + 4] & otherbitmap.words[k + 4];
      answer.words[k + 5] = this.words[k + 5] & otherbitmap.words[k + 5];
      answer.words[k + 6] = this.words[k + 6] & otherbitmap.words[k + 6];
      answer.words[k + 7] = this.words[k + 7] & otherbitmap.words[k + 7];
    }
    for (; k < count; ++k) {
      answer.words[k] = this.words[k] & otherbitmap.words[k];
    }
    return answer;
  };

  // Computes the intersection between this bitset and another one,
  // the current bitmap is modified
  FastBitSet.prototype.equals = function (otherbitmap) {
    const mcount = Math.min(this.words.length, otherbitmap.words.length);
    for (let k = 0 | 0; k < mcount; ++k) {
      if (this.words[k] != otherbitmap.words[k]) return false;
    }
    if (this.words.length < otherbitmap.words.length) {
      const c = otherbitmap.words.length;
      for (let k = this.words.length; k < c; ++k) {
        if (otherbitmap.words[k] != 0) return false;
      }
    } else if (otherbitmap.words.length < this.words.length) {
      const c = this.words.length;
      for (let k = otherbitmap.words.length; k < c; ++k) {
        if (this.words[k] != 0) return false;
      }
    }
    return true;
  };

  // Computes the difference between this bitset and another one,
  // the current bitset is modified (and returned by the function)
  // (for this set A and other set B,
  //   this computes A = A - B  and returns A)
  FastBitSet.prototype.difference = function (otherbitmap) {
    const newcount = Math.min(this.words.length, otherbitmap.words.length);
    let k = 0 | 0;
    for (; k + 7 < newcount; k += 8) {
      this.words[k] &= ~otherbitmap.words[k];
      this.words[k + 1] &= ~otherbitmap.words[k + 1];
      this.words[k + 2] &= ~otherbitmap.words[k + 2];
      this.words[k + 3] &= ~otherbitmap.words[k + 3];
      this.words[k + 4] &= ~otherbitmap.words[k + 4];
      this.words[k + 5] &= ~otherbitmap.words[k + 5];
      this.words[k + 6] &= ~otherbitmap.words[k + 6];
      this.words[k + 7] &= ~otherbitmap.words[k + 7];
    }
    for (; k < newcount; ++k) {
      this.words[k] &= ~otherbitmap.words[k];
    }
    return this;
  };

  // Computes the difference between this bitset and another one,
  // a new bitmap is generated
  FastBitSet.prototype.new_difference = function (otherbitmap) {
    return this.clone().difference(otherbitmap); // should be fast enough
  };

  // Computes the difference between this bitset and another one,
  // the other bitset is modified (and returned by the function)
  // (for this set A and other set B,
  //   this computes B = A - B  and returns B)
  FastBitSet.prototype.difference2 = function (otherbitmap) {
    const mincount = Math.min(this.words.length, otherbitmap.words.length);
    let k = 0 | 0;
    for (; k + 7 < mincount; k += 8) {
      otherbitmap.words[k] = this.words[k] & ~otherbitmap.words[k];
      otherbitmap.words[k + 1] = this.words[k + 1] & ~otherbitmap.words[k + 1];
      otherbitmap.words[k + 2] = this.words[k + 2] & ~otherbitmap.words[k + 2];
      otherbitmap.words[k + 3] = this.words[k + 3] & ~otherbitmap.words[k + 3];
      otherbitmap.words[k + 4] = this.words[k + 4] & ~otherbitmap.words[k + 4];
      otherbitmap.words[k + 5] = this.words[k + 5] & ~otherbitmap.words[k + 5];
      otherbitmap.words[k + 6] = this.words[k + 6] & ~otherbitmap.words[k + 6];
      otherbitmap.words[k + 7] = this.words[k + 7] & ~otherbitmap.words[k + 7];
    }
    for (; k < mincount; ++k) {
      otherbitmap.words[k] = this.words[k] & ~otherbitmap.words[k];
    }
    // remaining words are all part of difference
    for (k = this.words.length - 1; k >= mincount; --k) {
      otherbitmap.words[k] = this.words[k];
    }
    otherbitmap.words.length = this.words.length;
    return otherbitmap;
  };

  // Computes the size of the difference between this bitset and another one
  FastBitSet.prototype.difference_size = function (otherbitmap) {
    const newcount = Math.min(this.words.length, otherbitmap.words.length);
    let answer = 0 | 0;
    let k = 0 | 0;
    for (; k < newcount; ++k) {
      answer += this.hammingWeight(this.words[k] & ~otherbitmap.words[k]);
    }
    const c = this.words.length;
    for (; k < c; ++k) {
      answer += this.hammingWeight(this.words[k]);
    }
    return answer;
  };

  // Computes the changed elements (XOR) between this bitset and another one,
  // the current bitset is modified (and returned by the function)
  FastBitSet.prototype.change = function (otherbitmap) {
    const mincount = Math.min(this.words.length, otherbitmap.words.length);
    let k = 0 | 0;
    for (; k + 7 < mincount; k += 8) {
      this.words[k] ^= otherbitmap.words[k];
      this.words[k + 1] ^= otherbitmap.words[k + 1];
      this.words[k + 2] ^= otherbitmap.words[k + 2];
      this.words[k + 3] ^= otherbitmap.words[k + 3];
      this.words[k + 4] ^= otherbitmap.words[k + 4];
      this.words[k + 5] ^= otherbitmap.words[k + 5];
      this.words[k + 6] ^= otherbitmap.words[k + 6];
      this.words[k + 7] ^= otherbitmap.words[k + 7];
    }
    for (; k < mincount; ++k) {
      this.words[k] ^= otherbitmap.words[k];
    }
    // remaining words are all part of change
    for (k = otherbitmap.words.length - 1; k >= mincount; --k) {
      this.words[k] = otherbitmap.words[k];
    }
    return this;
  };

  // Computes the change between this bitset and another one,
  // a new bitmap is generated
  FastBitSet.prototype.new_change = function (otherbitmap) {
    const answer = Object.create(FastBitSet.prototype);
    const count = Math.max(this.words.length, otherbitmap.words.length);
    answer.words = new Array(count);
    const mcount = Math.min(this.words.length, otherbitmap.words.length);
    let k = 0;
    for (; k + 7 < mcount; k += 8) {
      answer.words[k] = this.words[k] ^ otherbitmap.words[k];
      answer.words[k + 1] = this.words[k + 1] ^ otherbitmap.words[k + 1];
      answer.words[k + 2] = this.words[k + 2] ^ otherbitmap.words[k + 2];
      answer.words[k + 3] = this.words[k + 3] ^ otherbitmap.words[k + 3];
      answer.words[k + 4] = this.words[k + 4] ^ otherbitmap.words[k + 4];
      answer.words[k + 5] = this.words[k + 5] ^ otherbitmap.words[k + 5];
      answer.words[k + 6] = this.words[k + 6] ^ otherbitmap.words[k + 6];
      answer.words[k + 7] = this.words[k + 7] ^ otherbitmap.words[k + 7];
    }
    for (; k < mcount; ++k) {
      answer.words[k] = this.words[k] ^ otherbitmap.words[k];
    }

    const c = this.words.length;
    for (k = mcount; k < c; ++k) {
      answer.words[k] = this.words[k];
    }
    const c2 = otherbitmap.words.length;
    for (k = mcount; k < c2; ++k) {
      answer.words[k] = otherbitmap.words[k];
    }
    return answer;
  };

  // Computes the number of changed elements between this bitset and another one
  FastBitSet.prototype.change_size = function (otherbitmap) {
    const mincount = Math.min(this.words.length, otherbitmap.words.length);
    let answer = 0 | 0;
    let k = 0 | 0;
    for (; k < mincount; ++k) {
      answer += this.hammingWeight(this.words[k] ^ otherbitmap.words[k]);
    }
    const longer =
      this.words.length > otherbitmap.words.length ? this : otherbitmap;
    const c = longer.words.length;
    for (; k < c; ++k) {
      answer += this.hammingWeight(longer.words[k]);
    }
    return answer;
  };

  // Returns a string representation
  FastBitSet.prototype.toString = function () {
    return "{" + this.array().join(",") + "}";
  };

  // Computes the union between this bitset and another one,
  // the current bitset is modified  (and returned by the function)
  FastBitSet.prototype.union = function (otherbitmap) {
    const mcount = Math.min(this.words.length, otherbitmap.words.length);
    let k = 0 | 0;
    for (; k + 7 < mcount; k += 8) {
      this.words[k] |= otherbitmap.words[k];
      this.words[k + 1] |= otherbitmap.words[k + 1];
      this.words[k + 2] |= otherbitmap.words[k + 2];
      this.words[k + 3] |= otherbitmap.words[k + 3];
      this.words[k + 4] |= otherbitmap.words[k + 4];
      this.words[k + 5] |= otherbitmap.words[k + 5];
      this.words[k + 6] |= otherbitmap.words[k + 6];
      this.words[k + 7] |= otherbitmap.words[k + 7];
    }
    for (; k < mcount; ++k) {
      this.words[k] |= otherbitmap.words[k];
    }
    if (this.words.length < otherbitmap.words.length) {
      this.resize((otherbitmap.words.length << 5) - 1);
      const c = otherbitmap.words.length;
      for (let k = mcount; k < c; ++k) {
        this.words[k] = otherbitmap.words[k];
      }
    }
    return this;
  };

  FastBitSet.prototype.new_union = function (otherbitmap) {
    const answer = Object.create(FastBitSet.prototype);
    const count = Math.max(this.words.length, otherbitmap.words.length);
    answer.words = new Array(count);
    const mcount = Math.min(this.words.length, otherbitmap.words.length);
    let k = 0;
    for (; k + 7 < mcount; k += 8) {
      answer.words[k] = this.words[k] | otherbitmap.words[k];
      answer.words[k + 1] = this.words[k + 1] | otherbitmap.words[k + 1];
      answer.words[k + 2] = this.words[k + 2] | otherbitmap.words[k + 2];
      answer.words[k + 3] = this.words[k + 3] | otherbitmap.words[k + 3];
      answer.words[k + 4] = this.words[k + 4] | otherbitmap.words[k + 4];
      answer.words[k + 5] = this.words[k + 5] | otherbitmap.words[k + 5];
      answer.words[k + 6] = this.words[k + 6] | otherbitmap.words[k + 6];
      answer.words[k + 7] = this.words[k + 7] | otherbitmap.words[k + 7];
    }
    for (; k < mcount; ++k) {
      answer.words[k] = this.words[k] | otherbitmap.words[k];
    }
    const c = this.words.length;
    for (k = mcount; k < c; ++k) {
      answer.words[k] = this.words[k];
    }
    const c2 = otherbitmap.words.length;
    for (k = mcount; k < c2; ++k) {
      answer.words[k] = otherbitmap.words[k];
    }
    return answer;
  };

  // Computes the size union between this bitset and another one
  FastBitSet.prototype.union_size = function (otherbitmap) {
    const mcount = Math.min(this.words.length, otherbitmap.words.length);
    let answer = 0 | 0;
    for (let k = 0 | 0; k < mcount; ++k) {
      answer += this.hammingWeight(this.words[k] | otherbitmap.words[k]);
    }
    if (this.words.length < otherbitmap.words.length) {
      const c = otherbitmap.words.length;
      for (let k = this.words.length; k < c; ++k) {
        answer += this.hammingWeight(otherbitmap.words[k] | 0);
      }
    } else {
      const c = this.words.length;
      for (let k = otherbitmap.words.length; k < c; ++k) {
        answer += this.hammingWeight(this.words[k] | 0);
      }
    }
    return answer;
  };

  ///////////////

  var FastBitSet_1 = FastBitSet;

  var FastBitSet$1 = /*@__PURE__*/getDefaultExportFromCjs(FastBitSet_1);

  const clone = function (val) {
    try {
      return structuredClone(val);
    } catch (e) {
      try {
        return JSON.parse(JSON.stringify(val));
      } catch (e2) {
        return val;
      }
    }
  };

  const humanize = function (str) {
    return str
      .replace(/^[\s_]+|[\s_]+$/g, '')
      .replace(/[_\s]+/g, ' ')
      .replace(/^[a-z]/, function (m) {
        return m.toUpperCase();
      });
  };

  const combination_indexes = function (facets, filters) {
    const indexes = {};

    filters.forEach((filter) => {
      if (Array.isArray(filter[0])) {
        let facet_union = new FastBitSet$1();
        const filter_keys = new Set();

        filter.forEach((disjunctive_filter) => {
          const [filter_key, filter_val] = disjunctive_filter;
          filter_keys.add(filter_key);
          const bits =
            facets.bits_data[filter_key]?.[filter_val] || new FastBitSet$1();
          facet_union = facet_union.new_union(bits);
        });

        filter_keys.forEach((filter_key) => {
          indexes[filter_key] = facet_union;
        });
      }
    });

    return indexes;
  };

  const filters_matrix = function (facets, query_filters) {
    const temp_facet = clone$1(facets);

    if (!temp_facet.bits_data_temp) {
      temp_facet.bits_data_temp = {};
    }

    if (!temp_facet.is_temp_copied) {
      for (const key in temp_facet.bits_data) {
        temp_facet.bits_data_temp[key] = {};
        for (const key2 in temp_facet.bits_data[key]) {
          temp_facet.bits_data_temp[key][key2] = temp_facet.bits_data[key][key2];
        }
      }
    }

    let union = null;

    if (Array.isArray(query_filters)) {
      query_filters.forEach((conjunction) => {
        let conjunctive_index = null;

        conjunction.forEach((filter) => {
          const [filter_key, filter_val] = filter;

          if (!temp_facet.bits_data_temp[filter_key]) {
            throw new Error('Panic. The key does not exist in facets lists.');
          }

          const facetData = temp_facet.bits_data_temp[filter_key][filter_val];

          if (facetData) {
            if (conjunctive_index) {
              conjunctive_index = conjunctive_index.new_intersection(facetData);
            } else {
              conjunctive_index = facetData;
            }
          } else {
            conjunctive_index = new FastBitSet$1();
          }
        });

        if (conjunctive_index) {
          if (union) {
            union = union.new_union(conjunctive_index);
          } else {
            union = conjunctive_index;
          }
        }
      });
    }

    if (union !== null) {
      for (const key in temp_facet.bits_data_temp) {
        for (const key2 in temp_facet.bits_data_temp[key]) {
          temp_facet.bits_data_temp[key][key2] =
            temp_facet.bits_data_temp[key][key2].new_intersection(union);
        }
      }
    }

    return temp_facet;
  };

  const matrix = function (facets, filters = []) {
    const temp_facet = clone$1(facets);

    temp_facet.bits_data_temp = {};
    for (const key in temp_facet.bits_data) {
      temp_facet.bits_data_temp[key] = {};
      for (const key2 in temp_facet.bits_data[key]) {
        temp_facet.bits_data_temp[key][key2] = temp_facet.bits_data[key][key2];
      }
    }

    temp_facet.is_temp_copied = true;

    let conjunctive_index;
    const disjunctive_indexes = combination_indexes(facets, filters);

    filters.forEach((filter) => {
      if (!Array.isArray(filter[0])) {
        const [filter_key, filter_val] = filter;
        const facetData = temp_facet.bits_data_temp[filter_key]?.[filter_val];

        if (conjunctive_index && facetData) {
          conjunctive_index = facetData.new_intersection(conjunctive_index);
        } else if (conjunctive_index && !facetData) {
          conjunctive_index = new FastBitSet$1([]);
        } else {
          conjunctive_index = facetData;
        }
      }
    });

    if (conjunctive_index) {
      for (const key in temp_facet.bits_data_temp) {
        for (const key2 in temp_facet.bits_data_temp[key]) {
          temp_facet.bits_data_temp[key][key2] =
            temp_facet.bits_data_temp[key][key2].new_intersection(
              conjunctive_index
            );
        }
      }
    }

    filters.forEach((filter) => {
      if (filter.length === 3 && filter[1] === '-') {
        const [filter_key, , filter_val] = filter;
        const negative_bits =
          temp_facet.bits_data_temp[filter_key]?.[filter_val]?.clone() ||
          new FastBitSet$1();

        for (const key in temp_facet.bits_data_temp) {
          for (const key2 in temp_facet.bits_data_temp[key]) {
            temp_facet.bits_data_temp[key][key2] =
              temp_facet.bits_data_temp[key][key2].new_difference(negative_bits);
          }
        }
      }
    });

    for (const key in temp_facet.bits_data_temp) {
      for (const key2 in temp_facet.bits_data_temp[key]) {
        for (const disjunctive_key in disjunctive_indexes) {
          if (disjunctive_key !== key) {
            temp_facet.bits_data_temp[key][key2] =
              temp_facet.bits_data_temp[key][key2].new_intersection(
                disjunctive_indexes[disjunctive_key]
              );
          }
        }
      }
    }

    return temp_facet;
  };

  const filters_ids = function (facets_data) {
    return Object.values(facets_data).reduce((output, values) => {
      Object.values(values).forEach((facet_indexes) => {
        output = output.new_union(facet_indexes);
      });
      return output;
    }, new FastBitSet$1([]));
  };

  const facets_ids = function (facets_data, filters) {
    if (!facets_data || typeof facets_data !== 'object') {
      throw new Error('Invalid facets_data provided.');
    }

    if (!filters || typeof filters !== 'object') {
      return null;
    }

    const allFilters = Object.entries(filters).flatMap(
      ([field, filterArray]) =>
        Array.isArray(filterArray)
          ? filterArray.map((filter) => ({ field, filter }))
          : []
    );

    if (allFilters.length === 0) {
      return null;
    }

    const output = allFilters.reduce((acc, { field, filter }) => {
      const bitset = facets_data[field]?.[filter] || new FastBitSet$1([]);
      return acc.new_union(bitset);
    }, new FastBitSet$1([]));

    return output;
  };

  const index = function (items = [], fields = []) {
    const facets = {
      data: Object.create(null),
      bits_data: Object.create(null),
      bits_data_temp: Object.create(null),
    };

    let nextId = 1;

    fields.forEach((field) => {
      facets.data[field] = Object.create(null);
    });

    items.forEach((item) => {
      if (!item._id) {
        item._id = nextId++;
      }
    });

    items.forEach((item) => {
      fields.forEach((field) => {
        const fieldValue = item[field];

        if (Array.isArray(fieldValue)) {
          fieldValue.forEach((value) => {
            if (!facets.data[field][value]) {
              facets.data[field][value] = [];
            }
            facets.data[field][value].push(item._id);
          });
        } else if (typeof fieldValue !== 'undefined') {
          const value = fieldValue;
          if (!facets.data[field][value]) {
            facets.data[field][value] = [];
          }
          facets.data[field][value].push(item._id);
        }
      });
    });

    Object.keys(facets.data).forEach((field) => {
      facets.bits_data[field] = Object.create(null);
      facets.bits_data_temp[field] = Object.create(null);

      const values = facets.data[field];
      Object.keys(values).forEach((filter) => {
        const indexes = values[filter];
        const sorted_indexes = indexes.sort((a, b) => a - b);
        facets.bits_data[field][filter] = new FastBitSet$1(sorted_indexes);
        facets.data[field][filter] = sorted_indexes;
      });
    });

    return facets;
  };

  const getBuckets = function (data, input, aggregations) {
    let position = 1;

    return mapValues(data['bits_data_temp'], (v, k) => {
      let order;
      let sort;
      let size;
      let title;
      let show_facet_stats;
      let chosen_filters_on_top;
      let hide_zero_doc_count;

      if (aggregations[k]) {
        order = aggregations[k].order;
        sort = aggregations[k].sort;
        size = aggregations[k].size;
        title = aggregations[k].title;
        show_facet_stats = aggregations[k].show_facet_stats || false;
        chosen_filters_on_top = aggregations[k].chosen_filters_on_top !== false;
        hide_zero_doc_count = aggregations[k].hide_zero_doc_count || false;
      }

      let buckets = Object.entries(v)
        .map((v2) => {
          let filters = [];

          if (input && input.filters && input.filters[k]) {
            filters = input.filters[k];
          }

          const doc_count = v2[1].array().length;
          const isSelected = filters.some((f) => String(f) === String(v2[0]));

          if (hide_zero_doc_count && doc_count === 0 && !isSelected) {
            return;
          }

          return {
            key: v2[0],
            doc_count: doc_count,
            selected: isSelected,
          };
        })
        .filter(Boolean);

      let iteratees;
      let sort_order;

      if (isArray$1(sort)) {
        iteratees = sort || ['key'];
        sort_order = order || ['asc'];
      } else {
        if (sort === 'term' || sort === 'key') {
          iteratees = ['key'];
          sort_order = [order || 'asc'];
        } else {
          iteratees = ['doc_count', 'key'];
          sort_order = [order || 'desc', 'asc'];
        }

        if (chosen_filters_on_top) {
          iteratees.unshift('selected');
          sort_order.unshift('desc');
        }
      }

      buckets = orderBy(buckets, iteratees, sort_order);

      buckets = buckets.slice(0, size || 10);

      let calculated_facet_stats;

      if (show_facet_stats) {
        const facet_stats = [];
        Object.entries(v).forEach((v2) => {
          if (isNaN(v2[0])) {
            throw new Error('You cant use chars to calculate the facet_stats.');
          }

          if (v2[1].array().length > 0) {
            v2[1].forEach(() => {
              facet_stats.push(parseInt(v2[0]));
            });
          }
        });

        calculated_facet_stats = {
          min: minBy(facet_stats),
          max: maxBy(facet_stats),
          avg: meanBy(facet_stats),
          sum: sumBy(facet_stats),
        };
      }

      return {
        name: k,
        title: title || humanize(k),
        position: position++,
        buckets: buckets,
        ...(show_facet_stats && { facet_stats: calculated_facet_stats }),
      };
    });
  };

  // Boolean-parser.js
  // -----------------
  // License: MIT
  // More information on what this does, and how the whole library works can be
  // found in the README.md or on the github page.
  // https://github.com/riichard/boolean-parser-js/blob/master/README.md

  // Return true if arrays are equal
  function _arraysAreEqual(arrA, arrB) {
    if (!Array.isArray(arrA) || !Array.isArray(arrB))
    {
      throw new TypeError("both parameters have to be an array");
    }
    if (arrA.length !== arrB.length)
    {
      return false;
    }
    for (var i = 0; i < arrA.length; i++) {
      // No deep equal necessary
      if (arrA[i] !== arrB[i]){
        return false;
      }
    }
    return true;
  }

  // This function converts a boolean query to a 2 dimensional array.
  // a AND (b OR c)
  // Becomes:
  // [[a, b],[a,c]]
  // This works recursively and generates an array of all possible combination
  // of a matching query.
  // The output is meant to be easily parsed to see if there are any matches.
  // There are more efficient ways to match content to this query, though this is
  // the one that is most easy to maintain and limits risk of side-effects.
  // Especially when considering recursively nested queries.
  function parseBooleanQuery(searchPhrase) {

    // Remove outer brackets if they exist. EX: (a OR b) -> a OR b
    searchPhrase = removeOuterBrackets(searchPhrase);

    // remove double whitespaces
    searchPhrase = removeDoubleWhiteSpace(searchPhrase);

    // Split the phrase on the term 'OR', but don't do this on 'OR' that's in
    // between brackets. EX: a OR (b OR c) should not parse the `OR` in between b
    // and c.
    var ors = splitRoot('OR', searchPhrase);

    // Each parsed string returns a parsed array in this map function.
    var orPath = ors.map(function(andQuery) {

      // Split on the word 'AND'. Yet again, don't split `AND` that's written in
      // between brackets. We'll parse those later recursively.
      var ands = splitRoot('AND', andQuery);

      // All nested parsed queries will be stored in `nestedPaths`.
      // Nested means 'in between brackets'.
      var nestedPaths = [];

      // All that's not nested will be stored in the andPath array.
      // This array contains words that will later be merged with the parsed
      // queries from nestedPaths.
      var andPath = [];

      // Iterate trough all the strings from the AND query
      for (var i = 0; i < ands.length; i++) {
        // If the string contains brackets, parse it recursively, and add it to
        // `nestedPaths`.
        if (containsBrackets(ands[i])) {
          nestedPaths.push(parseBooleanQuery(ands[i]));
        }

        // If it doesn't. Push the word to `andPath`.
        else {
          andPath.push(ands[i]);
        }
      }

      // Merge the andPath and the nested OR paths together as one `AND` path
      nestedPaths.push([andPath]);

      // Merge all `ANDs` and `ORs` together in one OR query
      return orsAndMerge(nestedPaths);
    });

    // Merge all OR query paths together into one Array.
    return mergeOrs(orPath);
  }

  // Removes double whitespace in a string
  // In: a b  c\nd\te
  // Out: a b c d e
  function removeDoubleWhiteSpace(phrase) {
    return phrase.replace(/[\s]+/g, ' ');
  }

  // Merges 2 or paths together in an AND fashion
  // in:
  //  orPathA: [ [ a ], [ b ] ]
  //  orPathB: [ [ c, d ], [ e ] ]
  // out:
  //  [
  //    [ a, c, d ],
  //    [ b, c, d],
  //    [ a, e ],
  //    [ b, e ]
  //  ]
  function orAndOrMerge(orPathA, orPathB) {
    var result = [];
    orPathA.forEach(function(andPathA) {
      orPathB.forEach(function(andPathB) {
        result.push(andAndMerge(andPathA, andPathB));
      });
    });

    return result;
  }

  // Merges multiple OR paths into one OR path, in an AND fashion
  // in:
  //  [
  //    [ [ a ], [ b ] ],
  //    [ [ c, d ], [ e ] ]
  //    [ [ f ] ]
  //  ]
  // out:
  //  [
  //    [ a, c, d, f ],
  //    [ b, c, d, f ],
  //    [ a, e, f ],
  //    [ b, e, f ]
  //  ]
  function orsAndMerge(ors) {
    var result = [[]];
    for (var i = 0; i < ors.length; i++) {
      result = orAndOrMerge(result, ors[i]);
    }

    return result;
  }

  // Removes duplicate and paths within an or path
  // in:
  //  [ [ a, b ], [ c ], [ b, a ] ]
  // out:
  //  [ [ a, b ], [ c ] ]
  //
  // with order matters
  // in:
  //  [ [ a, b ], [ c ], [ b, a ] ]
  // out:
  //  [ [ a, b ], [ c ], [ b, a ] ]
  function deduplicateOr(orPath, orderMatters) {
    var path = orderMatters ?
      orPath :
      orPath.map(function(item) { return item.sort() });

    return path.reduce(function(memo, current){
      for (var i = 0; i < memo.length; i++) {
        if (_arraysAreEqual(memo[i], current)) {
          return memo;
        }
      }
      memo.push(current);
      return memo;
    }, []);
  }

  // in -> x = [ a, b ], y = [ c, d ]
  // out -> [ a, b, c, d ]
  function andAndMerge(a, b) {
    return a.concat(b);
  }

  // Merges an array of OR queries, containing AND queries to a single OR query
  // In:
  // [ [ [ a, b ], [ c ] ],
  //   [ [ d ] ],
  //   [ [ e ], [ f, g ] ] ]
  // Out:
  // [ [ a, b ], [ c ], [ d ], [ e ], [ f, g ] ]
  function mergeOrs(ors) {
    var result = ors[0];
    for (var i = 1; i < ors.length; i++) {
      result = result.concat(ors[i]);
    }

    return result;
  }

  // Removes the bracket at the beginning and end of a string. Only if they both
  // exist. Otherwise it returns the original phrase.
  // Ex: (a OR b) -> a OR b
  // But yet doesn't remove the brackets when the last bracket isn't linked to
  // the first bracket.
  // Ex: (a OR b) AND (x OR y) -> (a OR b) AND (x OR y)
  function removeOuterBrackets(phrase) {
    // If the first character is a bracket
    if (phrase.charAt(0) === '(') {

      // Now we'll see if the closing bracket to the first character is the last
      // character. If so. Remove the brackets. Otherwise, leave it as it is.
      // We'll check that by incrementing the counter with every opening bracket,
      // and decrement it with each closing bracket.
      // When the counter hits 0. We are at the end bracket.
      var counter = 0;
      for (var i = 0; i < phrase.length; i++) {

        // Increment the counter at each '('
        if (phrase.charAt(i) === '(') counter++;

        // Decrement the counter at each ')'
        else if (phrase.charAt(i) === ')') counter--;

        // If the counter is at 0, we are at the closing bracket.
        if (counter === 0) {

          // If we are not at the end of the sentence, Return the
          // phrase as-is without modifying it
          if (i !== phrase.length - 1) {
            return phrase;
          }

          // If we are at the end, return the phrase without the surrounding brackets.
          else {
            return phrase.substring(1, phrase.length - 1);
          }
        }
      }

    }

    return phrase;
  }

  // Returns boolean true when string contains brackets '(' or ')', at any
  // position within the string
  // Ex: (b AND c)  -> true
  // Ex: b AND c    -> false
  function containsBrackets(str) {
    return !!~str.search(/\(|\)/);
  }

  // Splits a phrase into multiple strings by a split term. Like the split
  // function.
  // But then ignores the split terms that occur in between brackets
  // Example when splitting on AND:
  // In: a AND (b AND c)
  // Out: ['a', '(b AND c)']
  // We do this by using the built in 'split' function. But as soon as we notice
  // our string contains brackets, we create a temporary string, append any
  // folling string from the `split` results. And stop doing that when we counted
  // as many opening brackets as closing brackets. Then append that string to the
  // results as a single string.
  function splitRoot(splitTerm, phrase) {
    var termSplit = phrase.split(' ' + splitTerm + ' ');
    var result = [];
    var tempNested = [];
    for (var i = 0; i < termSplit.length; i++) {

      // If we are dealing with a split in a nested query,
      // add it to the tempNested array, and rebuild the incorrectly parsed nested query
      // later, by re-joining the array with the `splitTerm`, to make it look
      // like it's original state.
      if (containsBrackets(termSplit[i]) || tempNested.length > 0) {
        tempNested.push(termSplit[i]);

        // When the tempNested contains just as much opening brackets as closing
        // brackets, we can declare it as 'complete'.
        var tempNestedString =  '' + tempNested;
        var countOpeningBrackets = (tempNestedString.match(/\(/g) || []).length;
        var countClosingBrackets = (tempNestedString.match(/\)/g) || []).length;

        // If the amouth of opening brackets is the same as the amount of
        // closing brackets, then the string is complete.
        if (countOpeningBrackets === countClosingBrackets) {
          result.push(tempNested.join(' ' + splitTerm + ' '));

          // Clear the tempNested for the next round
          tempNested = [];
        }
      }

      // In case we are NOT dealing with a nested query
      else {
        result.push(termSplit[i]);
      }
    }

    return result;
  }

  // Export all functions as a module
  var booleanParser = {
    deduplicateOr: deduplicateOr,
    andAndMerge: andAndMerge,
    orAndOrMerge: orAndOrMerge,
    orsAndMerge: orsAndMerge,
    mergeOrs: mergeOrs,
    splitRoot: splitRoot,
    removeDoubleWhiteSpace: removeDoubleWhiteSpace,
    removeOuterBrackets: removeOuterBrackets,
    parseBooleanQuery: parseBooleanQuery,
    containsBrackets: containsBrackets
  };

  var booleanParser$1 = /*@__PURE__*/getDefaultExportFromCjs(booleanParser);

  const mergeAggregations = function (aggregations, input) {
    const result = {};

    for (const key in aggregations) {
      const val = { ...aggregations[key] };

      val.field = val.field || key;
      val.filters = (input.filters && input.filters[key]) || [];
      val.not_filters =
        (input.exclude_filters && input.exclude_filters[key]) ||
        (input.not_filters && input.not_filters[key]) ||
        [];

      result[key] = val;
    }

    return result;
  };

  const input_to_facet_filters = function (input, config) {
    const filters = [];

    for (const key in input.filters) {
      const values = input.filters[key];
      if (values && values.length) {
        if (config[key]?.conjunction !== false) {
          values.forEach((value) => {
            filters.push([key, value]);
          });
        } else {
          const temp = values.map((value) => [key, value]);
          filters.push(temp);
        }
      }
    }

    for (const key in input.not_filters) {
      const values = input.not_filters[key];
      if (values && values.length) {
        values.forEach((value) => {
          filters.push([key, '-', value]);
        });
      }
    }

    return filters;
  };

  const parse_boolean_query = function (query) {
    const result = booleanParser$1.parseBooleanQuery(query);

    return result.map((v1) => {
      if (Array.isArray(v1)) {
        return v1.map((v2) => {
          if (Array.isArray(v2)) {
            return v2.map((v3) => {
              return v3;
            });
          } else {
            return v2.split(':');
          }
        });
      } else {
        return v1.split(':');
      }
    });
  };

  const normalizeConjunction = (value) => {
    if (typeof value === 'boolean') {
      return value ? 'AND' : 'OR';
    }
    if (typeof value === 'string') {
      return value.toUpperCase() === 'OR' ? 'OR' : 'AND';
    }
    return 'AND';
  };

  /**
   * Builds a boolean query string from runtime facet selections.
   * Respects per-facet conjunction (AND/OR). Unknown facets are ignored.
   */
  const buildFiltersQueryFromFacets = function (facets, configuration) {
    if (!facets || typeof facets !== 'object') {
      return;
    }

    const aggregations = (configuration && configuration.aggregations) || {};
    const expressions = [];

    Object.keys(facets).forEach((facetName) => {
      if (!aggregations[facetName]) {
        return;
      }

      const selected = facets[facetName]?.selected || [];
      if (!Array.isArray(selected) || selected.length === 0) {
        return;
      }

      const conjunction = normalizeConjunction(
        facets[facetName]?.options?.conjunction,
      );

      const parts = selected.map((val) => {
        const stringVal = String(val);
        if (stringVal.includes(' ') || stringVal.includes(':')) {
          return `${facetName}:"${stringVal.replace(/"/g, '\\"')}"`;
        }
        return `${facetName}:${stringVal}`;
      });

      let expr;
      if (conjunction === 'OR') {
        expr = parts.length > 1 ? `(${parts.join(' OR ')})` : parts[0];
      } else {
        expr = parts.join(' AND ');
      }

      expressions.push(expr);
    });

    if (!expressions.length) {
      return;
    }

    return expressions.join(' AND ');
  };

  /**
   * Builds per-facet filters and temporary aggregation overrides based on runtime options.
   */
  const normalizeRuntimeFacetConfig = function (facets, configuration) {
    const baseAggregations = (configuration && configuration.aggregations) || {};
    const filters = Object.create(null);
    let hasFilters = false;

    const newAggregations = { ...baseAggregations };

    Object.keys(facets || {}).forEach((facetName) => {
      const facetConfig = baseAggregations[facetName];
      if (!facetConfig) {
        return;
      }

      const selected = facets[facetName]?.selected;
      if (Array.isArray(selected) && selected.length) {
        filters[facetName] = selected;
        hasFilters = true;
      }

      const options = facets[facetName]?.options;
      if (options) {
        const mapped = {};

        if (options.conjunction !== undefined) {
          const conj = normalizeConjunction(options.conjunction);
          mapped.conjunction = conj === 'AND';
        }

        if (typeof options.size === 'number') {
          mapped.size = options.size;
        }

        if (options.sortBy === 'key') {
          mapped.sort = 'key';
          mapped.order = options.sortDir || facetConfig.order;
        } else if (options.sortBy === 'count') {
          mapped.sort = undefined;
          mapped.order = options.sortDir || facetConfig.order;
        } else if (options.sortDir) {
          mapped.order = options.sortDir;
        }

        if (typeof options.hideZero === 'boolean') {
          mapped.hide_zero_doc_count = options.hideZero;
        }

        if (typeof options.chosenOnTop === 'boolean') {
          mapped.chosen_filters_on_top = options.chosenOnTop;
        }

        if (typeof options.showStats === 'boolean') {
          mapped.show_facet_stats = options.showStats;
        }

        if (Object.keys(mapped).length) {
          newAggregations[facetName] = {
            ...baseAggregations[facetName],
            ...mapped,
          };
        }
      }
    });

    return {
      hasFilters,
      filters: hasFilters ? filters : undefined,
      aggregations: newAggregations,
    };
  };

  /**
   * search by filters
   */
  function search(items, input, configuration, fulltext, facets) {
    input = input || Object.create(null);

    const normalizeNumber = (value) => {
      if (typeof value === 'number') {
        return value;
      }
      const parsed = parseInt(value, 10);
      return parsed;
    };

    let per_page = normalizeNumber(input.per_page);
    if (!Number.isFinite(per_page) || per_page < 0) {
      per_page = 12;
    }

    let page = normalizeNumber(input.page);
    if (!Number.isFinite(page) || page < 1) {
      page = 1;
    }

    // Allow per_page to be zero to support queries that only need aggregations
    if (per_page === 0) {
      page = 1;
    }
    const is_all_filtered_items = input.is_all_filtered_items || false;

    if (configuration.native_search_enabled === false && input.query) {
      throw new Error(
        'The "query" option is not working once native search is disabled'
      );
    }

    let search_time = 0;
    const total_time_start = new Date().getTime();
    let query_ids;
    // all ids bitmap
    let filtered_indexes_bitmap = facets.bits_ids();
    let _ids;
    let all_filtered_items;

    if (input._ids) {
      query_ids = new FastBitSet$1(input._ids);
      _ids = input._ids;
    } else if (input.ids) {
      _ids = facets.internal_ids_from_ids_map(input.ids);

      if (input.filter) {
        _ids = items
          .filter((v) => _ids.includes(v._id))
          .filter(input.filter)
          .map((v) => v._id);
      }
      //console.log(_ids);
      query_ids = new FastBitSet$1(_ids);
    } else if (fulltext && (input.query || input.filter)) {
      const search_start_time = new Date().getTime();
      _ids = fulltext.search(input.query, input.filter);
      search_time = new Date().getTime() - search_start_time;
      query_ids = new FastBitSet$1(_ids);
    }

    let facets_time = new Date().getTime();
    const facet_result = facets.search(input, {
      query_ids: query_ids,
    });
    facets_time = new Date().getTime() - facets_time;

    if (query_ids) {
      filtered_indexes_bitmap = query_ids;
    }

    if (facet_result.ids) {
      filtered_indexes_bitmap = filtered_indexes_bitmap.new_intersection(
        facet_result.ids,
      );
    }

    if (facet_result.not_ids) {
      filtered_indexes_bitmap = filtered_indexes_bitmap.new_difference(
        facet_result.not_ids,
      );
    }

    // new filters to items
    // -------------------------------------
    let filtered_indexes = filtered_indexes_bitmap.array();

    let filtered_items = filtered_indexes.map((_id) => {
      return facets.get_item(_id);
    });

    /**
     * sorting items
     */
    let paginationApplied = false;
    const sorting_start_time = new Date().getTime();
    let sorting_time = 0;
    if (input.sort) {
      filtered_items = sorted_items(
        filtered_items,
        input.sort,
        configuration.sortings,
      );
    } else {
      if (_ids) {
        filtered_indexes = _ids.filter((v) => {
          return filtered_indexes_bitmap.has(v);
        });

        const filtered_items_indexes = filtered_indexes.slice(
          (page - 1) * per_page,
          page * per_page,
        );
        filtered_items = filtered_items_indexes.map((_id) => {
          return facets.get_item(_id);
        });

        paginationApplied = true;
      }
    }
    // pagination
    if (!paginationApplied) {
      all_filtered_items = is_all_filtered_items ? filtered_items : null;
      filtered_items = filtered_items.slice(
        (page - 1) * per_page,
        page * per_page,
      );
    }

    sorting_time = new Date().getTime() - sorting_start_time;

    const total_time = new Date().getTime() - total_time_start;

    //console.log(facet_result);

    return {
      pagination: {
        per_page: per_page,
        page: page,
        total: filtered_indexes.length,
      },
      timings: {
        total: total_time,
        facets: facets_time,
        //filter: filter_time,
        search: search_time,
        sorting: sorting_time,
      },
      data: {
        items: filtered_items,
        allFilteredItems: all_filtered_items,
        //aggregations: aggregations,
        aggregations: getBuckets(facet_result, input, configuration.aggregations),
      },
    };
  }

  /**
   * return items by sort
   */
  function sorted_items(items, sort, sortings) {
    if (sortings && sortings[sort]) {
      sort = sortings[sort];
    }

    if (sort.field) {
      const fields = Array.isArray(sort.field) ? sort.field : [sort.field];
      const orders = Array.isArray(sort.order) ? sort.order : [sort.order || 'asc'];

      // push null/undefined to the end for each field by prefixing with a boolean iteratee
      const iteratees = [];
      const iterateeOrders = [];

      fields.forEach((field, idx) => {
        iteratees.push((item) => (item[field] === null || item[field] === undefined ? 1 : 0));
        iterateeOrders.push('asc'); // keep non-null before nulls

        iteratees.push(field);
        iterateeOrders.push(orders[idx] || 'asc');
      });

      return orderBy(items, iteratees, iterateeOrders);
    }

    return items;
  }

  /**
   * returns list of elements in aggregation
   * useful for autocomplete or list all aggregation options
   */
  function similar(items, id, options) {
    options = options || Object.create(null);
    const per_page = options.per_page || 10;
    const minimum = options.minimum || 0;
    const page = options.page || 1;

    let item;

    for (let i = 0; i < items.length; ++i) {
      if (items[i].id == id) {
        item = items[i];
        break;
      }
    }

    if (!item) {
      return {
        pagination: {
          per_page: per_page,
          page: page,
          total: 0,
        },
        data: {
          items: [],
        },
      };
    }

    if (!options.field) {
      throw new Error('Please define field in options');
    }

    const field = options.field;
    let sorted_items = [];

    for (let i = 0; i < items.length; ++i) {
      if (items[i].id !== id) {
        const intersection = _intersection(item[field], items[i][field]);

        if (intersection.length >= minimum) {
          sorted_items.push({
            ...items[i],
            intersection_length: intersection.length,
          });
        }
      }
    }

    sorted_items = orderBy(sorted_items, ['intersection_length'], ['desc']);

    return {
      pagination: {
        per_page: per_page,
        page: page,
        total: sorted_items.length,
      },
      data: {
        items: sorted_items.slice((page - 1) * per_page, page * per_page),
      },
    };
  }

  /**
   * returns list of elements in specific facet
   * useful for autocomplete or list all aggregation options
   */
  function aggregation(items, input, configuration, fulltext, facets) {
    const per_page = input.per_page || 10;
    const page = input.page || 1;

    if (
      input.name &&
      (!configuration.aggregations || !configuration.aggregations[input.name])
    ) {
      throw new Error(
        'Please define aggregation "'.concat(input.name, '" in config'),
      );
    }

    const search_input = clone(input);

    search_input.page = 1;
    search_input.per_page = 0;

    if (!input.name) {
      throw new Error('field name is required');
    }

    const aggregationConfig = {
      ...configuration,
      aggregations: {
        ...configuration.aggregations,
        [input.name]: {
          ...configuration.aggregations[input.name],
          size: 10000,
        },
      },
    };

    const result = search(items, search_input, aggregationConfig, fulltext, facets);
    const buckets = result.data.aggregations[input.name].buckets;

    return {
      pagination: {
        per_page: per_page,
        page: page,
        total: buckets.length,
      },
      data: {
        buckets: buckets.slice((page - 1) * per_page, page * per_page),
      },
    };
  }

  var lunr$1 = {exports: {}};

  /**
   * lunr - http://lunrjs.com - A bit like Solr, but much smaller and not as bright - 1.0.0
   * Copyright (C) 2017 Oliver Nightingale
   * @license MIT
   */

  (function (module, exports) {
  (function(){

  	/**
  	 * Convenience function for instantiating a new lunr index and configuring it
  	 * with the default pipeline functions and the passed config function.
  	 *
  	 * When using this convenience function a new index will be created with the
  	 * following functions already in the pipeline:
  	 *
  	 * lunr.StopWordFilter - filters out any stop words before they enter the
  	 * index
  	 *
  	 * lunr.stemmer - stems the tokens before entering the index.
  	 *
  	 * Example:
  	 *
  	 *     var idx = lunr(function () {
  	 *       this.field('title', 10)
  	 *       this.field('tags', 100)
  	 *       this.field('body')
  	 *       
  	 *       this.ref('cid')
  	 *       
  	 *       this.pipeline.add(function () {
  	 *         // some custom pipeline function
  	 *       })
  	 *       
  	 *     })
  	 *
  	 * @param {Function} config A function that will be called with the new instance
  	 * of the lunr.Index as both its context and first parameter. It can be used to
  	 * customize the instance of new lunr.Index.
  	 * @namespace
  	 * @module
  	 * @returns {lunr.Index}
  	 *
  	 */
  	var lunr = function (config) {
  	  var idx = new lunr.Index;

  	  idx.pipeline.add(
  	    lunr.trimmer,
  	    lunr.stopWordFilter,
  	    lunr.stemmer
  	  );

  	  if (config) config.call(idx, idx);

  	  return idx
  	};

  	lunr.version = "1.0.0";
  	/*!
  	 * lunr.utils
  	 * Copyright (C) 2017 Oliver Nightingale
  	 */

  	/**
  	 * A namespace containing utils for the rest of the lunr library
  	 */
  	lunr.utils = {};

  	/**
  	 * Print a warning message to the console.
  	 *
  	 * @param {String} message The message to be printed.
  	 * @memberOf Utils
  	 */
  	lunr.utils.warn = (function (global) {
  	  return function (message) {
  	    if (global.console && console.warn) {
  	      console.warn(message);
  	    }
  	  }
  	})(this);

  	/**
  	 * Convert an object to a string.
  	 *
  	 * In the case of `null` and `undefined` the function returns
  	 * the empty string, in all other cases the result of calling
  	 * `toString` on the passed object is returned.
  	 *
  	 * @param {Any} obj The object to convert to a string.
  	 * @return {String} string representation of the passed object.
  	 * @memberOf Utils
  	 */
  	lunr.utils.asString = function (obj) {
  	  if (obj === void 0 || obj === null) {
  	    return ""
  	  } else {
  	    return obj.toString()
  	  }
  	};
  	/*!
  	 * lunr.EventEmitter
  	 * Copyright (C) 2017 Oliver Nightingale
  	 */

  	/**
  	 * lunr.EventEmitter is an event emitter for lunr. It manages adding and removing event handlers and triggering events and their handlers.
  	 *
  	 * @constructor
  	 */
  	lunr.EventEmitter = function () {
  	  this.events = {};
  	};

  	/**
  	 * Binds a handler function to a specific event(s).
  	 *
  	 * Can bind a single function to many different events in one call.
  	 *
  	 * @param {String} [eventName] The name(s) of events to bind this function to.
  	 * @param {Function} fn The function to call when an event is fired.
  	 * @memberOf EventEmitter
  	 */
  	lunr.EventEmitter.prototype.addListener = function () {
  	  var args = Array.prototype.slice.call(arguments),
  	      fn = args.pop(),
  	      names = args;

  	  if (typeof fn !== "function") throw new TypeError ("last argument must be a function")

  	  names.forEach(function (name) {
  	    if (!this.hasHandler(name)) this.events[name] = [];
  	    this.events[name].push(fn);
  	  }, this);
  	};

  	/**
  	 * Removes a handler function from a specific event.
  	 *
  	 * @param {String} eventName The name of the event to remove this function from.
  	 * @param {Function} fn The function to remove from an event.
  	 * @memberOf EventEmitter
  	 */
  	lunr.EventEmitter.prototype.removeListener = function (name, fn) {
  	  if (!this.hasHandler(name)) return

  	  var fnIndex = this.events[name].indexOf(fn);
  	  this.events[name].splice(fnIndex, 1);

  	  if (!this.events[name].length) delete this.events[name];
  	};

  	/**
  	 * Calls all functions bound to the given event.
  	 *
  	 * Additional data can be passed to the event handler as arguments to `emit`
  	 * after the event name.
  	 *
  	 * @param {String} eventName The name of the event to emit.
  	 * @memberOf EventEmitter
  	 */
  	lunr.EventEmitter.prototype.emit = function (name) {
  	  if (!this.hasHandler(name)) return

  	  var args = Array.prototype.slice.call(arguments, 1);

  	  this.events[name].forEach(function (fn) {
  	    fn.apply(undefined, args);
  	  });
  	};

  	/**
  	 * Checks whether a handler has ever been stored against an event.
  	 *
  	 * @param {String} eventName The name of the event to check.
  	 * @private
  	 * @memberOf EventEmitter
  	 */
  	lunr.EventEmitter.prototype.hasHandler = function (name) {
  	  return name in this.events
  	};

  	/*!
  	 * lunr.tokenizer
  	 * Copyright (C) 2017 Oliver Nightingale
  	 */

  	/**
  	 * A function for splitting a string into tokens ready to be inserted into
  	 * the search index. Uses `lunr.tokenizer.separator` to split strings, change
  	 * the value of this property to change how strings are split into tokens.
  	 *
  	 * @module
  	 * @param {String} obj The string to convert into tokens
  	 * @see lunr.tokenizer.separator
  	 * @returns {Array}
  	 */
  	lunr.tokenizer = function (obj) {
  	  if (!arguments.length || obj == null || obj == undefined) return []
  	  if (Array.isArray(obj)) return obj.map(function (t) { return lunr.utils.asString(t).toLowerCase() })

  	  return obj.toString().trim().toLowerCase().split(lunr.tokenizer.separator)
  	};

  	/**
  	 * The sperator used to split a string into tokens. Override this property to change the behaviour of
  	 * `lunr.tokenizer` behaviour when tokenizing strings. By default this splits on whitespace and hyphens.
  	 *
  	 * @static
  	 * @see lunr.tokenizer
  	 */
  	lunr.tokenizer.separator = /[\s\-]+/;

  	/**
  	 * Loads a previously serialised tokenizer.
  	 *
  	 * A tokenizer function to be loaded must already be registered with lunr.tokenizer.
  	 * If the serialised tokenizer has not been registered then an error will be thrown.
  	 *
  	 * @param {String} label The label of the serialised tokenizer.
  	 * @returns {Function}
  	 * @memberOf tokenizer
  	 */
  	lunr.tokenizer.load = function (label) {
  	  var fn = this.registeredFunctions[label];

  	  if (!fn) {
  	    throw new Error('Cannot load un-registered function: ' + label)
  	  }

  	  return fn
  	};

  	lunr.tokenizer.label = 'default';

  	lunr.tokenizer.registeredFunctions = {
  	  'default': lunr.tokenizer
  	};

  	/**
  	 * Register a tokenizer function.
  	 *
  	 * Functions that are used as tokenizers should be registered if they are to be used with a serialised index.
  	 *
  	 * Registering a function does not add it to an index, functions must still be associated with a specific index for them to be used when indexing and searching documents.
  	 *
  	 * @param {Function} fn The function to register.
  	 * @param {String} label The label to register this function with
  	 * @memberOf tokenizer
  	 */
  	lunr.tokenizer.registerFunction = function (fn, label) {
  	  if (label in this.registeredFunctions) {
  	    lunr.utils.warn('Overwriting existing tokenizer: ' + label);
  	  }

  	  fn.label = label;
  	  this.registeredFunctions[label] = fn;
  	};
  	/*!
  	 * lunr.Pipeline
  	 * Copyright (C) 2017 Oliver Nightingale
  	 */

  	/**
  	 * lunr.Pipelines maintain an ordered list of functions to be applied to all
  	 * tokens in documents entering the search index and queries being ran against
  	 * the index.
  	 *
  	 * An instance of lunr.Index created with the lunr shortcut will contain a
  	 * pipeline with a stop word filter and an English language stemmer. Extra
  	 * functions can be added before or after either of these functions or these
  	 * default functions can be removed.
  	 *
  	 * When run the pipeline will call each function in turn, passing a token, the
  	 * index of that token in the original list of all tokens and finally a list of
  	 * all the original tokens.
  	 *
  	 * The output of functions in the pipeline will be passed to the next function
  	 * in the pipeline. To exclude a token from entering the index the function
  	 * should return undefined, the rest of the pipeline will not be called with
  	 * this token.
  	 *
  	 * For serialisation of pipelines to work, all functions used in an instance of
  	 * a pipeline should be registered with lunr.Pipeline. Registered functions can
  	 * then be loaded. If trying to load a serialised pipeline that uses functions
  	 * that are not registered an error will be thrown.
  	 *
  	 * If not planning on serialising the pipeline then registering pipeline functions
  	 * is not necessary.
  	 *
  	 * @constructor
  	 */
  	lunr.Pipeline = function () {
  	  this._stack = [];
  	};

  	lunr.Pipeline.registeredFunctions = {};

  	/**
  	 * Register a function with the pipeline.
  	 *
  	 * Functions that are used in the pipeline should be registered if the pipeline
  	 * needs to be serialised, or a serialised pipeline needs to be loaded.
  	 *
  	 * Registering a function does not add it to a pipeline, functions must still be
  	 * added to instances of the pipeline for them to be used when running a pipeline.
  	 *
  	 * @param {Function} fn The function to check for.
  	 * @param {String} label The label to register this function with
  	 * @memberOf Pipeline
  	 */
  	lunr.Pipeline.registerFunction = function (fn, label) {
  	  if (label in this.registeredFunctions) {
  	    lunr.utils.warn('Overwriting existing registered function: ' + label);
  	  }

  	  fn.label = label;
  	  lunr.Pipeline.registeredFunctions[fn.label] = fn;
  	};

  	/**
  	 * Warns if the function is not registered as a Pipeline function.
  	 *
  	 * @param {Function} fn The function to check for.
  	 * @private
  	 * @memberOf Pipeline
  	 */
  	lunr.Pipeline.warnIfFunctionNotRegistered = function (fn) {
  	  var isRegistered = fn.label && (fn.label in this.registeredFunctions);

  	  if (!isRegistered) {
  	    lunr.utils.warn('Function is not registered with pipeline. This may cause problems when serialising the index.\n', fn);
  	  }
  	};

  	/**
  	 * Loads a previously serialised pipeline.
  	 *
  	 * All functions to be loaded must already be registered with lunr.Pipeline.
  	 * If any function from the serialised data has not been registered then an
  	 * error will be thrown.
  	 *
  	 * @param {Object} serialised The serialised pipeline to load.
  	 * @returns {lunr.Pipeline}
  	 * @memberOf Pipeline
  	 */
  	lunr.Pipeline.load = function (serialised) {
  	  var pipeline = new lunr.Pipeline;

  	  serialised.forEach(function (fnName) {
  	    var fn = lunr.Pipeline.registeredFunctions[fnName];

  	    if (fn) {
  	      pipeline.add(fn);
  	    } else {
  	      throw new Error('Cannot load un-registered function: ' + fnName)
  	    }
  	  });

  	  return pipeline
  	};

  	/**
  	 * Adds new functions to the end of the pipeline.
  	 *
  	 * Logs a warning if the function has not been registered.
  	 *
  	 * @param {Function} functions Any number of functions to add to the pipeline.
  	 * @memberOf Pipeline
  	 */
  	lunr.Pipeline.prototype.add = function () {
  	  var fns = Array.prototype.slice.call(arguments);

  	  fns.forEach(function (fn) {
  	    lunr.Pipeline.warnIfFunctionNotRegistered(fn);
  	    this._stack.push(fn);
  	  }, this);
  	};

  	/**
  	 * Adds a single function after a function that already exists in the
  	 * pipeline.
  	 *
  	 * Logs a warning if the function has not been registered.
  	 *
  	 * @param {Function} existingFn A function that already exists in the pipeline.
  	 * @param {Function} newFn The new function to add to the pipeline.
  	 * @memberOf Pipeline
  	 */
  	lunr.Pipeline.prototype.after = function (existingFn, newFn) {
  	  lunr.Pipeline.warnIfFunctionNotRegistered(newFn);

  	  var pos = this._stack.indexOf(existingFn);
  	  if (pos == -1) {
  	    throw new Error('Cannot find existingFn')
  	  }

  	  pos = pos + 1;
  	  this._stack.splice(pos, 0, newFn);
  	};

  	/**
  	 * Adds a single function before a function that already exists in the
  	 * pipeline.
  	 *
  	 * Logs a warning if the function has not been registered.
  	 *
  	 * @param {Function} existingFn A function that already exists in the pipeline.
  	 * @param {Function} newFn The new function to add to the pipeline.
  	 * @memberOf Pipeline
  	 */
  	lunr.Pipeline.prototype.before = function (existingFn, newFn) {
  	  lunr.Pipeline.warnIfFunctionNotRegistered(newFn);

  	  var pos = this._stack.indexOf(existingFn);
  	  if (pos == -1) {
  	    throw new Error('Cannot find existingFn')
  	  }

  	  this._stack.splice(pos, 0, newFn);
  	};

  	/**
  	 * Removes a function from the pipeline.
  	 *
  	 * @param {Function} fn The function to remove from the pipeline.
  	 * @memberOf Pipeline
  	 */
  	lunr.Pipeline.prototype.remove = function (fn) {
  	  var pos = this._stack.indexOf(fn);
  	  if (pos == -1) {
  	    return
  	  }

  	  this._stack.splice(pos, 1);
  	};

  	/**
  	 * Runs the current list of functions that make up the pipeline against the
  	 * passed tokens.
  	 *
  	 * @param {Array} tokens The tokens to run through the pipeline.
  	 * @returns {Array}
  	 * @memberOf Pipeline
  	 */
  	lunr.Pipeline.prototype.run = function (tokens) {
  	  var out = [],
  	      tokenLength = tokens.length,
  	      stackLength = this._stack.length;

  	  for (var i = 0; i < tokenLength; i++) {
  	    var token = tokens[i];

  	    for (var j = 0; j < stackLength; j++) {
  	      token = this._stack[j](token, i, tokens);
  	      if (token === void 0 || token === '') break
  	    }
  	    if (token !== void 0 && token !== '') out.push(token);
  	  }
  	  return out
  	};

  	/**
  	 * Resets the pipeline by removing any existing processors.
  	 *
  	 * @memberOf Pipeline
  	 */
  	lunr.Pipeline.prototype.reset = function () {
  	  this._stack = [];
  	};

  	/**
  	 * Returns a representation of the pipeline ready for serialisation.
  	 *
  	 * Logs a warning if the function has not been registered.
  	 *
  	 * @returns {Array}
  	 * @memberOf Pipeline
  	 */
  	lunr.Pipeline.prototype.toJSON = function () {
  	  return this._stack.map(function (fn) {
  	    lunr.Pipeline.warnIfFunctionNotRegistered(fn);

  	    return fn.label
  	  })
  	};
  	/*!
  	 * lunr.Vector
  	 * Copyright (C) 2017 Oliver Nightingale
  	 */

  	/**
  	 * lunr.Vectors implement vector related operations for
  	 * a series of elements.
  	 *
  	 * @constructor
  	 */
  	lunr.Vector = function () {
  	  this._magnitude = null;
  	  this.list = undefined;
  	  this.length = 0;
  	};

  	/**
  	 * lunr.Vector.Node is a simple struct for each node
  	 * in a lunr.Vector.
  	 *
  	 * @private
  	 * @param {Number} The index of the node in the vector.
  	 * @param {Object} The data at this node in the vector.
  	 * @param {lunr.Vector.Node} The node directly after this node in the vector.
  	 * @constructor
  	 * @memberOf Vector
  	 */
  	lunr.Vector.Node = function (idx, val, next) {
  	  this.idx = idx;
  	  this.val = val;
  	  this.next = next;
  	};

  	/**
  	 * Inserts a new value at a position in a vector.
  	 *
  	 * @param {Number} The index at which to insert a value.
  	 * @param {Object} The object to insert in the vector.
  	 * @memberOf Vector.
  	 */
  	lunr.Vector.prototype.insert = function (idx, val) {
  	  this._magnitude = undefined;
  	  var list = this.list;

  	  if (!list) {
  	    this.list = new lunr.Vector.Node (idx, val, list);
  	    return this.length++
  	  }

  	  if (idx < list.idx) {
  	    this.list = new lunr.Vector.Node (idx, val, list);
  	    return this.length++
  	  }

  	  var prev = list,
  	      next = list.next;

  	  while (next != undefined) {
  	    if (idx < next.idx) {
  	      prev.next = new lunr.Vector.Node (idx, val, next);
  	      return this.length++
  	    }

  	    prev = next, next = next.next;
  	  }

  	  prev.next = new lunr.Vector.Node (idx, val, next);
  	  return this.length++
  	};

  	/**
  	 * Calculates the magnitude of this vector.
  	 *
  	 * @returns {Number}
  	 * @memberOf Vector
  	 */
  	lunr.Vector.prototype.magnitude = function () {
  	  if (this._magnitude) return this._magnitude
  	  var node = this.list,
  	      sumOfSquares = 0,
  	      val;

  	  while (node) {
  	    val = node.val;
  	    sumOfSquares += val * val;
  	    node = node.next;
  	  }

  	  return this._magnitude = Math.sqrt(sumOfSquares)
  	};

  	/**
  	 * Calculates the dot product of this vector and another vector.
  	 *
  	 * @param {lunr.Vector} otherVector The vector to compute the dot product with.
  	 * @returns {Number}
  	 * @memberOf Vector
  	 */
  	lunr.Vector.prototype.dot = function (otherVector) {
  	  var node = this.list,
  	      otherNode = otherVector.list,
  	      dotProduct = 0;

  	  while (node && otherNode) {
  	    if (node.idx < otherNode.idx) {
  	      node = node.next;
  	    } else if (node.idx > otherNode.idx) {
  	      otherNode = otherNode.next;
  	    } else {
  	      dotProduct += node.val * otherNode.val;
  	      node = node.next;
  	      otherNode = otherNode.next;
  	    }
  	  }

  	  return dotProduct
  	};

  	/**
  	 * Calculates the cosine similarity between this vector and another
  	 * vector.
  	 *
  	 * @param {lunr.Vector} otherVector The other vector to calculate the
  	 * similarity with.
  	 * @returns {Number}
  	 * @memberOf Vector
  	 */
  	lunr.Vector.prototype.similarity = function (otherVector) {
  	  return this.dot(otherVector) / (this.magnitude() * otherVector.magnitude())
  	};
  	/*!
  	 * lunr.SortedSet
  	 * Copyright (C) 2017 Oliver Nightingale
  	 */

  	/**
  	 * lunr.SortedSets are used to maintain an array of uniq values in a sorted
  	 * order.
  	 *
  	 * @constructor
  	 */
  	lunr.SortedSet = function () {
  	  this.length = 0;
  	  this.elements = [];
  	};

  	/**
  	 * Loads a previously serialised sorted set.
  	 *
  	 * @param {Array} serialisedData The serialised set to load.
  	 * @returns {lunr.SortedSet}
  	 * @memberOf SortedSet
  	 */
  	lunr.SortedSet.load = function (serialisedData) {
  	  var set = new this;

  	  set.elements = serialisedData;
  	  set.length = serialisedData.length;

  	  return set
  	};

  	/**
  	 * Inserts new items into the set in the correct position to maintain the
  	 * order.
  	 *
  	 * @param {Object} The objects to add to this set.
  	 * @memberOf SortedSet
  	 */
  	lunr.SortedSet.prototype.add = function () {
  	  var i, element;

  	  for (i = 0; i < arguments.length; i++) {
  	    element = arguments[i];
  	    if (~this.indexOf(element)) continue
  	    this.elements.splice(this.locationFor(element), 0, element);
  	  }

  	  this.length = this.elements.length;
  	};

  	/**
  	 * Converts this sorted set into an array.
  	 *
  	 * @returns {Array}
  	 * @memberOf SortedSet
  	 */
  	lunr.SortedSet.prototype.toArray = function () {
  	  return this.elements.slice()
  	};

  	/**
  	 * Creates a new array with the results of calling a provided function on every
  	 * element in this sorted set.
  	 *
  	 * Delegates to Array.prototype.map and has the same signature.
  	 *
  	 * @param {Function} fn The function that is called on each element of the
  	 * set.
  	 * @param {Object} ctx An optional object that can be used as the context
  	 * for the function fn.
  	 * @returns {Array}
  	 * @memberOf SortedSet
  	 */
  	lunr.SortedSet.prototype.map = function (fn, ctx) {
  	  return this.elements.map(fn, ctx)
  	};

  	/**
  	 * Executes a provided function once per sorted set element.
  	 *
  	 * Delegates to Array.prototype.forEach and has the same signature.
  	 *
  	 * @param {Function} fn The function that is called on each element of the
  	 * set.
  	 * @param {Object} ctx An optional object that can be used as the context
  	 * @memberOf SortedSet
  	 * for the function fn.
  	 */
  	lunr.SortedSet.prototype.forEach = function (fn, ctx) {
  	  return this.elements.forEach(fn, ctx)
  	};

  	/**
  	 * Returns the index at which a given element can be found in the
  	 * sorted set, or -1 if it is not present.
  	 *
  	 * @param {Object} elem The object to locate in the sorted set.
  	 * @returns {Number}
  	 * @memberOf SortedSet
  	 */
  	lunr.SortedSet.prototype.indexOf = function (elem) {
  	  var start = 0,
  	      end = this.elements.length,
  	      sectionLength = end - start,
  	      pivot = start + Math.floor(sectionLength / 2),
  	      pivotElem = this.elements[pivot];

  	  while (sectionLength > 1) {
  	    if (pivotElem === elem) return pivot

  	    if (pivotElem < elem) start = pivot;
  	    if (pivotElem > elem) end = pivot;

  	    sectionLength = end - start;
  	    pivot = start + Math.floor(sectionLength / 2);
  	    pivotElem = this.elements[pivot];
  	  }

  	  if (pivotElem === elem) return pivot

  	  return -1
  	};

  	/**
  	 * Returns the position within the sorted set that an element should be
  	 * inserted at to maintain the current order of the set.
  	 *
  	 * This function assumes that the element to search for does not already exist
  	 * in the sorted set.
  	 *
  	 * @param {Object} elem The elem to find the position for in the set
  	 * @returns {Number}
  	 * @memberOf SortedSet
  	 */
  	lunr.SortedSet.prototype.locationFor = function (elem) {
  	  var start = 0,
  	      end = this.elements.length,
  	      sectionLength = end - start,
  	      pivot = start + Math.floor(sectionLength / 2),
  	      pivotElem = this.elements[pivot];

  	  while (sectionLength > 1) {
  	    if (pivotElem < elem) start = pivot;
  	    if (pivotElem > elem) end = pivot;

  	    sectionLength = end - start;
  	    pivot = start + Math.floor(sectionLength / 2);
  	    pivotElem = this.elements[pivot];
  	  }

  	  if (pivotElem > elem) return pivot
  	  if (pivotElem < elem) return pivot + 1
  	};

  	/**
  	 * Creates a new lunr.SortedSet that contains the elements in the intersection
  	 * of this set and the passed set.
  	 *
  	 * @param {lunr.SortedSet} otherSet The set to intersect with this set.
  	 * @returns {lunr.SortedSet}
  	 * @memberOf SortedSet
  	 */
  	lunr.SortedSet.prototype.intersect = function (otherSet) {
  	  var intersectSet = new lunr.SortedSet,
  	      i = 0, j = 0,
  	      a_len = this.length, b_len = otherSet.length,
  	      a = this.elements, b = otherSet.elements;

  	  while (true) {
  	    if (i > a_len - 1 || j > b_len - 1) break

  	    if (a[i] === b[j]) {
  	      intersectSet.add(a[i]);
  	      i++, j++;
  	      continue
  	    }

  	    if (a[i] < b[j]) {
  	      i++;
  	      continue
  	    }

  	    if (a[i] > b[j]) {
  	      j++;
  	      continue
  	    }
  	  }
  	  return intersectSet
  	};

  	/**
  	 * Makes a copy of this set
  	 *
  	 * @returns {lunr.SortedSet}
  	 * @memberOf SortedSet
  	 */
  	lunr.SortedSet.prototype.clone = function () {
  	  var clone = new lunr.SortedSet;

  	  clone.elements = this.toArray();
  	  clone.length = clone.elements.length;

  	  return clone
  	};

  	/**
  	 * Creates a new lunr.SortedSet that contains the elements in the union
  	 * of this set and the passed set.
  	 *
  	 * @param {lunr.SortedSet} otherSet The set to union with this set.
  	 * @returns {lunr.SortedSet}
  	 * @memberOf SortedSet
  	 */
  	lunr.SortedSet.prototype.union = function (otherSet) {
  	  var longSet, shortSet, unionSet;

  	  if (this.length >= otherSet.length) {
  	    longSet = this, shortSet = otherSet;
  	  } else {
  	    longSet = otherSet, shortSet = this;
  	  }

  	  unionSet = longSet.clone();

  	  for(var i = 0, shortSetElements = shortSet.toArray(); i < shortSetElements.length; i++){
  	    unionSet.add(shortSetElements[i]);
  	  }

  	  return unionSet
  	};

  	/**
  	 * Returns a representation of the sorted set ready for serialisation.
  	 *
  	 * @returns {Array}
  	 * @memberOf SortedSet
  	 */
  	lunr.SortedSet.prototype.toJSON = function () {
  	  return this.toArray()
  	};
  	/*!
  	 * lunr.Index
  	 * Copyright (C) 2017 Oliver Nightingale
  	 */

  	/**
  	 * lunr.Index is object that manages a search index.  It contains the indexes
  	 * and stores all the tokens and document lookups.  It also provides the main
  	 * user facing API for the library.
  	 *
  	 * @constructor
  	 */
  	lunr.Index = function () {
  	  this._fields = [];
  	  this._ref = 'id';
  	  this.pipeline = new lunr.Pipeline;
  	  this.documentStore = new lunr.Store;
  	  this.tokenStore = new lunr.TokenStore;
  	  this.corpusTokens = new lunr.SortedSet;
  	  this.eventEmitter =  new lunr.EventEmitter;
  	  this.tokenizerFn = lunr.tokenizer;

  	  this._idfCache = {};

  	  this.on('add', 'remove', 'update', (function () {
  	    this._idfCache = {};
  	  }).bind(this));
  	};

  	/**
  	 * Bind a handler to events being emitted by the index.
  	 *
  	 * The handler can be bound to many events at the same time.
  	 *
  	 * @param {String} [eventName] The name(s) of events to bind the function to.
  	 * @param {Function} fn The serialised set to load.
  	 * @memberOf Index
  	 */
  	lunr.Index.prototype.on = function () {
  	  var args = Array.prototype.slice.call(arguments);
  	  return this.eventEmitter.addListener.apply(this.eventEmitter, args)
  	};

  	/**
  	 * Removes a handler from an event being emitted by the index.
  	 *
  	 * @param {String} eventName The name of events to remove the function from.
  	 * @param {Function} fn The serialised set to load.
  	 * @memberOf Index
  	 */
  	lunr.Index.prototype.off = function (name, fn) {
  	  return this.eventEmitter.removeListener(name, fn)
  	};

  	/**
  	 * Loads a previously serialised index.
  	 *
  	 * Issues a warning if the index being imported was serialised
  	 * by a different version of lunr.
  	 *
  	 * @param {Object} serialisedData The serialised set to load.
  	 * @returns {lunr.Index}
  	 * @memberOf Index
  	 */
  	lunr.Index.load = function (serialisedData) {
  	  if (serialisedData.version !== lunr.version) {
  	    lunr.utils.warn('version mismatch: current ' + lunr.version + ' importing ' + serialisedData.version);
  	  }

  	  var idx = new this;

  	  idx._fields = serialisedData.fields;
  	  idx._ref = serialisedData.ref;

  	  idx.tokenizer(lunr.tokenizer.load(serialisedData.tokenizer));
  	  idx.documentStore = lunr.Store.load(serialisedData.documentStore);
  	  idx.tokenStore = lunr.TokenStore.load(serialisedData.tokenStore);
  	  idx.corpusTokens = lunr.SortedSet.load(serialisedData.corpusTokens);
  	  idx.pipeline = lunr.Pipeline.load(serialisedData.pipeline);

  	  return idx
  	};

  	/**
  	 * Adds a field to the list of fields that will be searchable within documents
  	 * in the index.
  	 *
  	 * An optional boost param can be passed to affect how much tokens in this field
  	 * rank in search results, by default the boost value is 1.
  	 *
  	 * Fields should be added before any documents are added to the index, fields
  	 * that are added after documents are added to the index will only apply to new
  	 * documents added to the index.
  	 *
  	 * @param {String} fieldName The name of the field within the document that
  	 * should be indexed
  	 * @param {Number} boost An optional boost that can be applied to terms in this
  	 * field.
  	 * @returns {lunr.Index}
  	 * @memberOf Index
  	 */
  	lunr.Index.prototype.field = function (fieldName, opts) {
  	  var opts = opts || {},
  	      field = { name: fieldName, boost: opts.boost || 1 };

  	  this._fields.push(field);
  	  return this
  	};

  	/**
  	 * Sets the property used to uniquely identify documents added to the index,
  	 * by default this property is 'id'.
  	 *
  	 * This should only be changed before adding documents to the index, changing
  	 * the ref property without resetting the index can lead to unexpected results.
  	 *
  	 * The value of ref can be of any type but it _must_ be stably comparable and
  	 * orderable.
  	 *
  	 * @param {String} refName The property to use to uniquely identify the
  	 * documents in the index.
  	 * @param {Boolean} emitEvent Whether to emit add events, defaults to true
  	 * @returns {lunr.Index}
  	 * @memberOf Index
  	 */
  	lunr.Index.prototype.ref = function (refName) {
  	  this._ref = refName;
  	  return this
  	};

  	/**
  	 * Sets the tokenizer used for this index.
  	 *
  	 * By default the index will use the default tokenizer, lunr.tokenizer. The tokenizer
  	 * should only be changed before adding documents to the index. Changing the tokenizer
  	 * without re-building the index can lead to unexpected results.
  	 *
  	 * @param {Function} fn The function to use as a tokenizer.
  	 * @returns {lunr.Index}
  	 * @memberOf Index
  	 */
  	lunr.Index.prototype.tokenizer = function (fn) {
  	  var isRegistered = fn.label && (fn.label in lunr.tokenizer.registeredFunctions);

  	  if (!isRegistered) {
  	    lunr.utils.warn('Function is not a registered tokenizer. This may cause problems when serialising the index');
  	  }

  	  this.tokenizerFn = fn;
  	  return this
  	};

  	/**
  	 * Add a document to the index.
  	 *
  	 * This is the way new documents enter the index, this function will run the
  	 * fields from the document through the index's pipeline and then add it to
  	 * the index, it will then show up in search results.
  	 *
  	 * An 'add' event is emitted with the document that has been added and the index
  	 * the document has been added to. This event can be silenced by passing false
  	 * as the second argument to add.
  	 *
  	 * @param {Object} doc The document to add to the index.
  	 * @param {Boolean} emitEvent Whether or not to emit events, default true.
  	 * @memberOf Index
  	 */
  	lunr.Index.prototype.add = function (doc, emitEvent) {
  	  var docTokens = {},
  	      allDocumentTokens = new lunr.SortedSet,
  	      docRef = doc[this._ref],
  	      emitEvent = emitEvent === undefined ? true : emitEvent;

  	  this._fields.forEach(function (field) {
  	    var fieldTokens = this.pipeline.run(this.tokenizerFn(doc[field.name]));

  	    docTokens[field.name] = fieldTokens;

  	    for (var i = 0; i < fieldTokens.length; i++) {
  	      var token = fieldTokens[i];
  	      allDocumentTokens.add(token);
  	      this.corpusTokens.add(token);
  	    }
  	  }, this);

  	  this.documentStore.set(docRef, allDocumentTokens);

  	  for (var i = 0; i < allDocumentTokens.length; i++) {
  	    var token = allDocumentTokens.elements[i];
  	    var tf = 0;

  	    for (var j = 0; j < this._fields.length; j++){
  	      var field = this._fields[j];
  	      var fieldTokens = docTokens[field.name];
  	      var fieldLength = fieldTokens.length;

  	      if (!fieldLength) continue

  	      var tokenCount = 0;
  	      for (var k = 0; k < fieldLength; k++){
  	        if (fieldTokens[k] === token){
  	          tokenCount++;
  	        }
  	      }

  	      tf += (tokenCount / fieldLength * field.boost);
  	    }

  	    this.tokenStore.add(token, { ref: docRef, tf: tf });
  	  }
  	  if (emitEvent) this.eventEmitter.emit('add', doc, this);
  	};

  	/**
  	 * Removes a document from the index.
  	 *
  	 * To make sure documents no longer show up in search results they can be
  	 * removed from the index using this method.
  	 *
  	 * The document passed only needs to have the same ref property value as the
  	 * document that was added to the index, they could be completely different
  	 * objects.
  	 *
  	 * A 'remove' event is emitted with the document that has been removed and the index
  	 * the document has been removed from. This event can be silenced by passing false
  	 * as the second argument to remove.
  	 *
  	 * @param {Object} doc The document to remove from the index.
  	 * @param {Boolean} emitEvent Whether to emit remove events, defaults to true
  	 * @memberOf Index
  	 */
  	lunr.Index.prototype.remove = function (doc, emitEvent) {
  	  var docRef = doc[this._ref],
  	      emitEvent = emitEvent === undefined ? true : emitEvent;

  	  if (!this.documentStore.has(docRef)) return

  	  var docTokens = this.documentStore.get(docRef);

  	  this.documentStore.remove(docRef);

  	  docTokens.forEach(function (token) {
  	    this.tokenStore.remove(token, docRef);
  	  }, this);

  	  if (emitEvent) this.eventEmitter.emit('remove', doc, this);
  	};

  	/**
  	 * Updates a document in the index.
  	 *
  	 * When a document contained within the index gets updated, fields changed,
  	 * added or removed, to make sure it correctly matched against search queries,
  	 * it should be updated in the index.
  	 *
  	 * This method is just a wrapper around `remove` and `add`
  	 *
  	 * An 'update' event is emitted with the document that has been updated and the index.
  	 * This event can be silenced by passing false as the second argument to update. Only
  	 * an update event will be fired, the 'add' and 'remove' events of the underlying calls
  	 * are silenced.
  	 *
  	 * @param {Object} doc The document to update in the index.
  	 * @param {Boolean} emitEvent Whether to emit update events, defaults to true
  	 * @see Index.prototype.remove
  	 * @see Index.prototype.add
  	 * @memberOf Index
  	 */
  	lunr.Index.prototype.update = function (doc, emitEvent) {
  	  var emitEvent = emitEvent === undefined ? true : emitEvent;

  	  this.remove(doc, false);
  	  this.add(doc, false);

  	  if (emitEvent) this.eventEmitter.emit('update', doc, this);
  	};

  	/**
  	 * Calculates the inverse document frequency for a token within the index.
  	 *
  	 * @param {String} token The token to calculate the idf of.
  	 * @see Index.prototype.idf
  	 * @private
  	 * @memberOf Index
  	 */
  	lunr.Index.prototype.idf = function (term) {
  	  var cacheKey = "@" + term;
  	  if (Object.prototype.hasOwnProperty.call(this._idfCache, cacheKey)) return this._idfCache[cacheKey]

  	  var documentFrequency = this.tokenStore.count(term),
  	      idf = 1;

  	  if (documentFrequency > 0) {
  	    idf = 1 + Math.log(this.documentStore.length / documentFrequency);
  	  }

  	  return this._idfCache[cacheKey] = idf
  	};

  	/**
  	 * Searches the index using the passed query.
  	 *
  	 * Queries should be a string, multiple words are allowed and will lead to an
  	 * AND based query, e.g. `idx.search('foo bar')` will run a search for
  	 * documents containing both 'foo' and 'bar'.
  	 *
  	 * All query tokens are passed through the same pipeline that document tokens
  	 * are passed through, so any language processing involved will be run on every
  	 * query term.
  	 *
  	 * Each query term is expanded, so that the term 'he' might be expanded to
  	 * 'hello' and 'help' if those terms were already included in the index.
  	 *
  	 * Matching documents are returned as an array of objects, each object contains
  	 * the matching document ref, as set for this index, and the similarity score
  	 * for this document against the query.
  	 *
  	 * @param {String} query The query to search the index with.
  	 * @returns {Object}
  	 * @see Index.prototype.idf
  	 * @see Index.prototype.documentVector
  	 * @memberOf Index
  	 */
  	lunr.Index.prototype.search = function (query) {
  	  var queryTokens = this.pipeline.run(this.tokenizerFn(query)),
  	      queryVector = new lunr.Vector,
  	      documentSets = [],
  	      fieldBoosts = this._fields.reduce(function (memo, f) { return memo + f.boost }, 0);

  	  var hasSomeToken = queryTokens.some(function (token) {
  	    return this.tokenStore.has(token)
  	  }, this);

  	  if (!hasSomeToken) return []

  	  queryTokens
  	    .forEach(function (token, i, tokens) {
  	      var tf = 1 / tokens.length * this._fields.length * fieldBoosts,
  	          self = this;

  	      var set = this.tokenStore.expand(token).reduce(function (memo, key) {
  	        var pos = self.corpusTokens.indexOf(key),
  	            idf = self.idf(key),
  	            similarityBoost = 1,
  	            set = new lunr.SortedSet;

  	        // if the expanded key is not an exact match to the token then
  	        // penalise the score for this key by how different the key is
  	        // to the token.
  	        if (key !== token) {
  	          var diff = Math.max(3, key.length - token.length);
  	          similarityBoost = 1 / Math.log(diff);
  	        }

  	        // calculate the query tf-idf score for this token
  	        // applying an similarityBoost to ensure exact matches
  	        // these rank higher than expanded terms
  	        if (pos > -1) queryVector.insert(pos, tf * idf * similarityBoost);

  	        // add all the documents that have this key into a set
  	        // ensuring that the type of key is preserved
  	        var matchingDocuments = self.tokenStore.get(key),
  	            refs = Object.keys(matchingDocuments),
  	            refsLen = refs.length;

  	        for (var i = 0; i < refsLen; i++) {
  	          set.add(matchingDocuments[refs[i]].ref);
  	        }

  	        return memo.union(set)
  	      }, new lunr.SortedSet);

  	      documentSets.push(set);
  	    }, this);

  	  var documentSet = documentSets.reduce(function (memo, set) {
  	    return memo.intersect(set)
  	  });

  	  return documentSet
  	    .map(function (ref) {
  	      return { ref: ref, score: queryVector.similarity(this.documentVector(ref)) }
  	    }, this)
  	    .sort(function (a, b) {
  	      return b.score - a.score
  	    })
  	};

  	/**
  	 * Generates a vector containing all the tokens in the document matching the
  	 * passed documentRef.
  	 *
  	 * The vector contains the tf-idf score for each token contained in the
  	 * document with the passed documentRef.  The vector will contain an element
  	 * for every token in the indexes corpus, if the document does not contain that
  	 * token the element will be 0.
  	 *
  	 * @param {Object} documentRef The ref to find the document with.
  	 * @returns {lunr.Vector}
  	 * @private
  	 * @memberOf Index
  	 */
  	lunr.Index.prototype.documentVector = function (documentRef) {
  	  var documentTokens = this.documentStore.get(documentRef),
  	      documentTokensLength = documentTokens.length,
  	      documentVector = new lunr.Vector;

  	  for (var i = 0; i < documentTokensLength; i++) {
  	    var token = documentTokens.elements[i],
  	        tf = this.tokenStore.get(token)[documentRef].tf,
  	        idf = this.idf(token);

  	    documentVector.insert(this.corpusTokens.indexOf(token), tf * idf);
  	  }
  	  return documentVector
  	};

  	/**
  	 * Returns a representation of the index ready for serialisation.
  	 *
  	 * @returns {Object}
  	 * @memberOf Index
  	 */
  	lunr.Index.prototype.toJSON = function () {
  	  return {
  	    version: lunr.version,
  	    fields: this._fields,
  	    ref: this._ref,
  	    tokenizer: this.tokenizerFn.label,
  	    documentStore: this.documentStore.toJSON(),
  	    tokenStore: this.tokenStore.toJSON(),
  	    corpusTokens: this.corpusTokens.toJSON(),
  	    pipeline: this.pipeline.toJSON()
  	  }
  	};

  	/**
  	 * Applies a plugin to the current index.
  	 *
  	 * A plugin is a function that is called with the index as its context.
  	 * Plugins can be used to customise or extend the behaviour the index
  	 * in some way. A plugin is just a function, that encapsulated the custom
  	 * behaviour that should be applied to the index.
  	 *
  	 * The plugin function will be called with the index as its argument, additional
  	 * arguments can also be passed when calling use. The function will be called
  	 * with the index as its context.
  	 *
  	 * Example:
  	 *
  	 *     var myPlugin = function (idx, arg1, arg2) {
  	 *       // `this` is the index to be extended
  	 *       // apply any extensions etc here.
  	 *     }
  	 *
  	 *     var idx = lunr(function () {
  	 *       this.use(myPlugin, 'arg1', 'arg2')
  	 *     })
  	 *
  	 * @param {Function} plugin The plugin to apply.
  	 * @memberOf Index
  	 */
  	lunr.Index.prototype.use = function (plugin) {
  	  var args = Array.prototype.slice.call(arguments, 1);
  	  args.unshift(this);
  	  plugin.apply(this, args);
  	};
  	/*!
  	 * lunr.Store
  	 * Copyright (C) 2017 Oliver Nightingale
  	 */

  	/**
  	 * lunr.Store is a simple key-value store used for storing sets of tokens for
  	 * documents stored in index.
  	 *
  	 * @constructor
  	 * @module
  	 */
  	lunr.Store = function () {
  	  this.store = {};
  	  this.length = 0;
  	};

  	/**
  	 * Loads a previously serialised store
  	 *
  	 * @param {Object} serialisedData The serialised store to load.
  	 * @returns {lunr.Store}
  	 * @memberOf Store
  	 */
  	lunr.Store.load = function (serialisedData) {
  	  var store = new this;

  	  store.length = serialisedData.length;
  	  store.store = Object.keys(serialisedData.store).reduce(function (memo, key) {
  	    memo[key] = lunr.SortedSet.load(serialisedData.store[key]);
  	    return memo
  	  }, {});

  	  return store
  	};

  	/**
  	 * Stores the given tokens in the store against the given id.
  	 *
  	 * @param {Object} id The key used to store the tokens against.
  	 * @param {Object} tokens The tokens to store against the key.
  	 * @memberOf Store
  	 */
  	lunr.Store.prototype.set = function (id, tokens) {
  	  if (!this.has(id)) this.length++;
  	  this.store[id] = tokens;
  	};

  	/**
  	 * Retrieves the tokens from the store for a given key.
  	 *
  	 * @param {Object} id The key to lookup and retrieve from the store.
  	 * @returns {Object}
  	 * @memberOf Store
  	 */
  	lunr.Store.prototype.get = function (id) {
  	  return this.store[id]
  	};

  	/**
  	 * Checks whether the store contains a key.
  	 *
  	 * @param {Object} id The id to look up in the store.
  	 * @returns {Boolean}
  	 * @memberOf Store
  	 */
  	lunr.Store.prototype.has = function (id) {
  	  return id in this.store
  	};

  	/**
  	 * Removes the value for a key in the store.
  	 *
  	 * @param {Object} id The id to remove from the store.
  	 * @memberOf Store
  	 */
  	lunr.Store.prototype.remove = function (id) {
  	  if (!this.has(id)) return

  	  delete this.store[id];
  	  this.length--;
  	};

  	/**
  	 * Returns a representation of the store ready for serialisation.
  	 *
  	 * @returns {Object}
  	 * @memberOf Store
  	 */
  	lunr.Store.prototype.toJSON = function () {
  	  return {
  	    store: this.store,
  	    length: this.length
  	  }
  	};

  	/*!
  	 * lunr.stemmer
  	 * Copyright (C) 2017 Oliver Nightingale
  	 * Includes code from - http://tartarus.org/~martin/PorterStemmer/js.txt
  	 */

  	/**
  	 * lunr.stemmer is an english language stemmer, this is a JavaScript
  	 * implementation of the PorterStemmer taken from http://tartarus.org/~martin
  	 *
  	 * @module
  	 * @param {String} str The string to stem
  	 * @returns {String}
  	 * @see lunr.Pipeline
  	 */
  	lunr.stemmer = (function(){
  	  var step2list = {
  	      "ational" : "ate",
  	      "tional" : "tion",
  	      "enci" : "ence",
  	      "anci" : "ance",
  	      "izer" : "ize",
  	      "bli" : "ble",
  	      "alli" : "al",
  	      "entli" : "ent",
  	      "eli" : "e",
  	      "ousli" : "ous",
  	      "ization" : "ize",
  	      "ation" : "ate",
  	      "ator" : "ate",
  	      "alism" : "al",
  	      "iveness" : "ive",
  	      "fulness" : "ful",
  	      "ousness" : "ous",
  	      "aliti" : "al",
  	      "iviti" : "ive",
  	      "biliti" : "ble",
  	      "logi" : "log"
  	    },

  	    step3list = {
  	      "icate" : "ic",
  	      "ative" : "",
  	      "alize" : "al",
  	      "iciti" : "ic",
  	      "ical" : "ic",
  	      "ful" : "",
  	      "ness" : ""
  	    },

  	    c = "[^aeiou]",          // consonant
  	    v = "[aeiouy]",          // vowel
  	    C = c + "[^aeiouy]*",    // consonant sequence
  	    V = v + "[aeiou]*",      // vowel sequence

  	    mgr0 = "^(" + C + ")?" + V + C,               // [C]VC... is m>0
  	    meq1 = "^(" + C + ")?" + V + C + "(" + V + ")?$",  // [C]VC[V] is m=1
  	    mgr1 = "^(" + C + ")?" + V + C + V + C,       // [C]VCVC... is m>1
  	    s_v = "^(" + C + ")?" + v;                   // vowel in stem

  	  var re_mgr0 = new RegExp(mgr0);
  	  var re_mgr1 = new RegExp(mgr1);
  	  var re_meq1 = new RegExp(meq1);
  	  var re_s_v = new RegExp(s_v);

  	  var re_1a = /^(.+?)(ss|i)es$/;
  	  var re2_1a = /^(.+?)([^s])s$/;
  	  var re_1b = /^(.+?)eed$/;
  	  var re2_1b = /^(.+?)(ed|ing)$/;
  	  var re_1b_2 = /.$/;
  	  var re2_1b_2 = /(at|bl|iz)$/;
  	  var re3_1b_2 = new RegExp("([^aeiouylsz])\\1$");
  	  var re4_1b_2 = new RegExp("^" + C + v + "[^aeiouwxy]$");

  	  var re_1c = /^(.+?[^aeiou])y$/;
  	  var re_2 = /^(.+?)(ational|tional|enci|anci|izer|bli|alli|entli|eli|ousli|ization|ation|ator|alism|iveness|fulness|ousness|aliti|iviti|biliti|logi)$/;

  	  var re_3 = /^(.+?)(icate|ative|alize|iciti|ical|ful|ness)$/;

  	  var re_4 = /^(.+?)(al|ance|ence|er|ic|able|ible|ant|ement|ment|ent|ou|ism|ate|iti|ous|ive|ize)$/;
  	  var re2_4 = /^(.+?)(s|t)(ion)$/;

  	  var re_5 = /^(.+?)e$/;
  	  var re_5_1 = /ll$/;
  	  var re3_5 = new RegExp("^" + C + v + "[^aeiouwxy]$");

  	  var porterStemmer = function porterStemmer(w) {
  	    var   stem,
  	      suffix,
  	      firstch,
  	      re,
  	      re2,
  	      re3,
  	      re4;

  	    if (w.length < 3) { return w; }

  	    firstch = w.substr(0,1);
  	    if (firstch == "y") {
  	      w = firstch.toUpperCase() + w.substr(1);
  	    }

  	    // Step 1a
  	    re = re_1a;
  	    re2 = re2_1a;

  	    if (re.test(w)) { w = w.replace(re,"$1$2"); }
  	    else if (re2.test(w)) { w = w.replace(re2,"$1$2"); }

  	    // Step 1b
  	    re = re_1b;
  	    re2 = re2_1b;
  	    if (re.test(w)) {
  	      var fp = re.exec(w);
  	      re = re_mgr0;
  	      if (re.test(fp[1])) {
  	        re = re_1b_2;
  	        w = w.replace(re,"");
  	      }
  	    } else if (re2.test(w)) {
  	      var fp = re2.exec(w);
  	      stem = fp[1];
  	      re2 = re_s_v;
  	      if (re2.test(stem)) {
  	        w = stem;
  	        re2 = re2_1b_2;
  	        re3 = re3_1b_2;
  	        re4 = re4_1b_2;
  	        if (re2.test(w)) {  w = w + "e"; }
  	        else if (re3.test(w)) { re = re_1b_2; w = w.replace(re,""); }
  	        else if (re4.test(w)) { w = w + "e"; }
  	      }
  	    }

  	    // Step 1c - replace suffix y or Y by i if preceded by a non-vowel which is not the first letter of the word (so cry -> cri, by -> by, say -> say)
  	    re = re_1c;
  	    if (re.test(w)) {
  	      var fp = re.exec(w);
  	      stem = fp[1];
  	      w = stem + "i";
  	    }

  	    // Step 2
  	    re = re_2;
  	    if (re.test(w)) {
  	      var fp = re.exec(w);
  	      stem = fp[1];
  	      suffix = fp[2];
  	      re = re_mgr0;
  	      if (re.test(stem)) {
  	        w = stem + step2list[suffix];
  	      }
  	    }

  	    // Step 3
  	    re = re_3;
  	    if (re.test(w)) {
  	      var fp = re.exec(w);
  	      stem = fp[1];
  	      suffix = fp[2];
  	      re = re_mgr0;
  	      if (re.test(stem)) {
  	        w = stem + step3list[suffix];
  	      }
  	    }

  	    // Step 4
  	    re = re_4;
  	    re2 = re2_4;
  	    if (re.test(w)) {
  	      var fp = re.exec(w);
  	      stem = fp[1];
  	      re = re_mgr1;
  	      if (re.test(stem)) {
  	        w = stem;
  	      }
  	    } else if (re2.test(w)) {
  	      var fp = re2.exec(w);
  	      stem = fp[1] + fp[2];
  	      re2 = re_mgr1;
  	      if (re2.test(stem)) {
  	        w = stem;
  	      }
  	    }

  	    // Step 5
  	    re = re_5;
  	    if (re.test(w)) {
  	      var fp = re.exec(w);
  	      stem = fp[1];
  	      re = re_mgr1;
  	      re2 = re_meq1;
  	      re3 = re3_5;
  	      if (re.test(stem) || (re2.test(stem) && !(re3.test(stem)))) {
  	        w = stem;
  	      }
  	    }

  	    re = re_5_1;
  	    re2 = re_mgr1;
  	    if (re.test(w) && re2.test(w)) {
  	      re = re_1b_2;
  	      w = w.replace(re,"");
  	    }

  	    // and turn initial Y back to y

  	    if (firstch == "y") {
  	      w = firstch.toLowerCase() + w.substr(1);
  	    }

  	    return w;
  	  };

  	  return porterStemmer;
  	})();

  	lunr.Pipeline.registerFunction(lunr.stemmer, 'stemmer');
  	/*!
  	 * lunr.stopWordFilter
  	 * Copyright (C) 2017 Oliver Nightingale
  	 */

  	/**
  	 * lunr.generateStopWordFilter builds a stopWordFilter function from the provided
  	 * list of stop words.
  	 *
  	 * The built in lunr.stopWordFilter is built using this generator and can be used
  	 * to generate custom stopWordFilters for applications or non English languages.
  	 *
  	 * @module
  	 * @param {Array} token The token to pass through the filter
  	 * @returns {Function}
  	 * @see lunr.Pipeline
  	 * @see lunr.stopWordFilter
  	 */
  	lunr.generateStopWordFilter = function (stopWords) {
  	  var words = stopWords.reduce(function (memo, stopWord) {
  	    memo[stopWord] = stopWord;
  	    return memo
  	  }, {});

  	  return function (token) {
  	    if (token && words[token] !== token) return token
  	  }
  	};

  	/**
  	 * lunr.stopWordFilter is an English language stop word list filter, any words
  	 * contained in the list will not be passed through the filter.
  	 *
  	 * This is intended to be used in the Pipeline. If the token does not pass the
  	 * filter then undefined will be returned.
  	 *
  	 * @module
  	 * @param {String} token The token to pass through the filter
  	 * @returns {String}
  	 * @see lunr.Pipeline
  	 */
  	lunr.stopWordFilter = lunr.generateStopWordFilter([
  	  'a',
  	  'able',
  	  'about',
  	  'across',
  	  'after',
  	  'all',
  	  'almost',
  	  'also',
  	  'am',
  	  'among',
  	  'an',
  	  'and',
  	  'any',
  	  'are',
  	  'as',
  	  'at',
  	  'be',
  	  'because',
  	  'been',
  	  'but',
  	  'by',
  	  'can',
  	  'cannot',
  	  'could',
  	  'dear',
  	  'did',
  	  'do',
  	  'does',
  	  'either',
  	  'else',
  	  'ever',
  	  'every',
  	  'for',
  	  'from',
  	  'get',
  	  'got',
  	  'had',
  	  'has',
  	  'have',
  	  'he',
  	  'her',
  	  'hers',
  	  'him',
  	  'his',
  	  'how',
  	  'however',
  	  'i',
  	  'if',
  	  'in',
  	  'into',
  	  'is',
  	  'it',
  	  'its',
  	  'just',
  	  'least',
  	  'let',
  	  'like',
  	  'likely',
  	  'may',
  	  'me',
  	  'might',
  	  'most',
  	  'must',
  	  'my',
  	  'neither',
  	  'no',
  	  'nor',
  	  'not',
  	  'of',
  	  'off',
  	  'often',
  	  'on',
  	  'only',
  	  'or',
  	  'other',
  	  'our',
  	  'own',
  	  'rather',
  	  'said',
  	  'say',
  	  'says',
  	  'she',
  	  'should',
  	  'since',
  	  'so',
  	  'some',
  	  'than',
  	  'that',
  	  'the',
  	  'their',
  	  'them',
  	  'then',
  	  'there',
  	  'these',
  	  'they',
  	  'this',
  	  'tis',
  	  'to',
  	  'too',
  	  'twas',
  	  'us',
  	  'wants',
  	  'was',
  	  'we',
  	  'were',
  	  'what',
  	  'when',
  	  'where',
  	  'which',
  	  'while',
  	  'who',
  	  'whom',
  	  'why',
  	  'will',
  	  'with',
  	  'would',
  	  'yet',
  	  'you',
  	  'your'
  	]);

  	lunr.Pipeline.registerFunction(lunr.stopWordFilter, 'stopWordFilter');
  	/*!
  	 * lunr.trimmer
  	 * Copyright (C) 2017 Oliver Nightingale
  	 */

  	/**
  	 * lunr.trimmer is a pipeline function for trimming non word
  	 * characters from the begining and end of tokens before they
  	 * enter the index.
  	 *
  	 * This implementation may not work correctly for non latin
  	 * characters and should either be removed or adapted for use
  	 * with languages with non-latin characters.
  	 *
  	 * @module
  	 * @param {String} token The token to pass through the filter
  	 * @returns {String}
  	 * @see lunr.Pipeline
  	 */
  	lunr.trimmer = function (token) {
  	  return token.replace(/^\W+/, '').replace(/\W+$/, '')
  	};

  	lunr.Pipeline.registerFunction(lunr.trimmer, 'trimmer');
  	/*!
  	 * lunr.stemmer
  	 * Copyright (C) 2017 Oliver Nightingale
  	 * Includes code from - http://tartarus.org/~martin/PorterStemmer/js.txt
  	 */

  	/**
  	 * lunr.TokenStore is used for efficient storing and lookup of the reverse
  	 * index of token to document ref.
  	 *
  	 * @constructor
  	 */
  	lunr.TokenStore = function () {
  	  this.root = { docs: {} };
  	  this.length = 0;
  	};

  	/**
  	 * Loads a previously serialised token store
  	 *
  	 * @param {Object} serialisedData The serialised token store to load.
  	 * @returns {lunr.TokenStore}
  	 * @memberOf TokenStore
  	 */
  	lunr.TokenStore.load = function (serialisedData) {
  	  var store = new this;

  	  store.root = serialisedData.root;
  	  store.length = serialisedData.length;

  	  return store
  	};

  	/**
  	 * Adds a new token doc pair to the store.
  	 *
  	 * By default this function starts at the root of the current store, however
  	 * it can start at any node of any token store if required.
  	 *
  	 * @param {String} token The token to store the doc under
  	 * @param {Object} doc The doc to store against the token
  	 * @param {Object} root An optional node at which to start looking for the
  	 * correct place to enter the doc, by default the root of this lunr.TokenStore
  	 * is used.
  	 * @memberOf TokenStore
  	 */
  	lunr.TokenStore.prototype.add = function (token, doc, root) {
  	  var root = root || this.root,
  	      key = token.charAt(0),
  	      rest = token.slice(1);

  	  if (!(key in root)) root[key] = {docs: {}};

  	  if (rest.length === 0) {
  	    root[key].docs[doc.ref] = doc;
  	    this.length += 1;
  	    return
  	  } else {
  	    return this.add(rest, doc, root[key])
  	  }
  	};

  	/**
  	 * Checks whether this key is contained within this lunr.TokenStore.
  	 *
  	 * By default this function starts at the root of the current store, however
  	 * it can start at any node of any token store if required.
  	 *
  	 * @param {String} token The token to check for
  	 * @param {Object} root An optional node at which to start
  	 * @memberOf TokenStore
  	 */
  	lunr.TokenStore.prototype.has = function (token) {
  	  if (!token) return false

  	  var node = this.root;

  	  for (var i = 0; i < token.length; i++) {
  	    if (!node[token.charAt(i)]) return false

  	    node = node[token.charAt(i)];
  	  }

  	  return true
  	};

  	/**
  	 * Retrieve a node from the token store for a given token.
  	 *
  	 * By default this function starts at the root of the current store, however
  	 * it can start at any node of any token store if required.
  	 *
  	 * @param {String} token The token to get the node for.
  	 * @param {Object} root An optional node at which to start.
  	 * @returns {Object}
  	 * @see TokenStore.prototype.get
  	 * @memberOf TokenStore
  	 */
  	lunr.TokenStore.prototype.getNode = function (token) {
  	  if (!token) return {}

  	  var node = this.root;

  	  for (var i = 0; i < token.length; i++) {
  	    if (!node[token.charAt(i)]) return {}

  	    node = node[token.charAt(i)];
  	  }

  	  return node
  	};

  	/**
  	 * Retrieve the documents for a node for the given token.
  	 *
  	 * By default this function starts at the root of the current store, however
  	 * it can start at any node of any token store if required.
  	 *
  	 * @param {String} token The token to get the documents for.
  	 * @param {Object} root An optional node at which to start.
  	 * @returns {Object}
  	 * @memberOf TokenStore
  	 */
  	lunr.TokenStore.prototype.get = function (token, root) {
  	  return this.getNode(token, root).docs || {}
  	};

  	lunr.TokenStore.prototype.count = function (token, root) {
  	  return Object.keys(this.get(token, root)).length
  	};

  	/**
  	 * Remove the document identified by ref from the token in the store.
  	 *
  	 * By default this function starts at the root of the current store, however
  	 * it can start at any node of any token store if required.
  	 *
  	 * @param {String} token The token to get the documents for.
  	 * @param {String} ref The ref of the document to remove from this token.
  	 * @param {Object} root An optional node at which to start.
  	 * @returns {Object}
  	 * @memberOf TokenStore
  	 */
  	lunr.TokenStore.prototype.remove = function (token, ref) {
  	  if (!token) return
  	  var node = this.root;

  	  for (var i = 0; i < token.length; i++) {
  	    if (!(token.charAt(i) in node)) return
  	    node = node[token.charAt(i)];
  	  }

  	  delete node.docs[ref];
  	};

  	/**
  	 * Find all the possible suffixes of the passed token using tokens
  	 * currently in the store.
  	 *
  	 * @param {String} token The token to expand.
  	 * @returns {Array}
  	 * @memberOf TokenStore
  	 */
  	lunr.TokenStore.prototype.expand = function (token, memo) {
  	  var root = this.getNode(token),
  	      docs = root.docs || {},
  	      memo = memo || [];

  	  if (Object.keys(docs).length) memo.push(token);

  	  Object.keys(root)
  	    .forEach(function (key) {
  	      if (key === 'docs') return

  	      memo.concat(this.expand(token + key, memo));
  	    }, this);

  	  return memo
  	};

  	/**
  	 * Returns a representation of the token store ready for serialisation.
  	 *
  	 * @returns {Object}
  	 * @memberOf TokenStore
  	 */
  	lunr.TokenStore.prototype.toJSON = function () {
  	  return {
  	    root: this.root,
  	    length: this.length
  	  }
  	}

  	  /**
  	   * export the module via AMD, CommonJS or as a browser global
  	   * Export code from https://github.com/umdjs/umd/blob/master/returnExports.js
  	   */
  	  ;(function (root, factory) {
  	    {
  	      /**
  	       * Node. Does not work with strict CommonJS, but
  	       * only CommonJS-like enviroments that support module.exports,
  	       * like Node.
  	       */
  	      module.exports = factory();
  	    }
  	  }(this, function () {
  	    /**
  	     * Just return a value to define the module export.
  	     * This example returns an object, but the module
  	     * can return a function as the exported value.
  	     */
  	    return lunr
  	  }));
  	})(); 
  } (lunr$1));

  var lunrExports = lunr$1.exports;
  var lunr = /*@__PURE__*/getDefaultExportFromCjs(lunrExports);

  /**
   * responsible for making full text searching on items
   * config provide only searchableFields
   */
  class Fulltext {
    constructor(items, config) {
      this.store = new Map();

      // Load from snapshot when provided
      if (config?.fulltextSnapshot) {
        // Ensure the snapshot is plain JSON (no SortedSet instances)
        const plainIndex = JSON.parse(JSON.stringify(config.fulltextSnapshot.index));
        this.idx = lunr.Index.load(plainIndex);
        this.store = new Map(config.fulltextSnapshot.store);
        return;
      }

      // creating index
      this.idx = lunr(function () {
        // currently schema hardcoded
        this.field('name', { boost: 10 });

        const searchableFields = config?.searchableFields || [];
        searchableFields.forEach((field) => this.field(field));
        this.ref('_id');

        /**
         * Remove the stemmer and stopWordFilter from the pipeline
         * stemmer: https://github.com/olivernn/lunr.js/issues/328
         * stopWordFilter: https://github.com/olivernn/lunr.js/issues/233
         */
        if (config?.isExactSearch) {
          this.pipeline.remove(lunr.stemmer);
          this.pipeline.remove(lunr.stopWordFilter);
        }

        /**
         * Remove the stopWordFilter from the pipeline
         * stopWordFilter: https://github.com/itemsapi/itemsjs/issues/46
         */
        if (config?.removeStopWordFilter) {
          this.pipeline.remove(lunr.stopWordFilter);
        }
      });

      let i = 1;
      (items || []).map((item) => {
        // preserve preexisting internal id if present
        if (item._id === undefined || item._id === null) {
          item._id = i;
        }
        ++i;

        this.idx.add(item);
        this.store.set(item._id, item);
      });
    }

    serialize() {
      // Produce JSON-safe snapshot to allow storing without lunr classes inside
      return {
        index: JSON.parse(JSON.stringify(this.idx)),
        store: [...this.store.entries()],
      };
    }

    search_full(query, filter) {
      return this.search(query, filter).map((v) => this.store.get(v));
    }

    search(query, filter) {
      if (!(filter instanceof Function)) {
        if (!query) {
          return [...this.store.keys()];
        } else {
          return this.idx.search(query).map((v) => v.ref);
        }
      }

      const items = query
        ? this.idx.search(query).map((v) => this.store.get(v.ref))
        : [...this.store.values()];

      return items.filter(filter).map((v) => v._id);
    }
  }

  /**
   * responsible for making faceted search
   */
  class Facets {
    constructor(items, configuration) {
      configuration = configuration || Object.create(null);
      configuration.aggregations = configuration.aggregations || Object.create(null);
      this._items = items;
      this.config = configuration.aggregations;
      const custom_id_field = configuration.custom_id_field || 'id';
      this.facets = configuration.facetsSnapshot
        ? this._loadFromSnapshot(configuration.facetsSnapshot)
        : index(items, keys(configuration.aggregations));

      this._items_map = Object.create(null);
      this._ids = [];

      let i = 1;
      map(items, (item) => {
        // When loading from snapshot, try to restore original internal ids
        if (configuration.facetsSnapshot?.idsMap && item[custom_id_field]) {
          const mappedId = configuration.facetsSnapshot.idsMap[item[custom_id_field]];
          if (mappedId !== undefined) {
            item._id = mappedId;
          }
        } else if (
          configuration.facetsSnapshot?.ids &&
          configuration.facetsSnapshot.ids.length >= i
        ) {
          item._id = configuration.facetsSnapshot.ids[i - 1];
        } else if (item._id === undefined || item._id === null) {
          // Try to reuse _id if already present
          item._id = i;
        }

        this._ids.push(item._id);
        this._items_map[item._id] = item;
        ++i;
      });

      this.ids_map = Object.create(null);

      if (items) {
        items.forEach((v) => {
          if (v[custom_id_field] && v._id) {
            this.ids_map[v[custom_id_field]] = v._id;
          }
        });
      }

      this._bits_ids = new FastBitSet$1(this._ids);
    }

    items() {
      return this._items;
    }

    bits_ids(ids) {
      if (ids) {
        return new FastBitSet$1(ids);
      }
      return this._bits_ids;
    }

    internal_ids_from_ids_map(ids) {
      return ids.map((v) => {
        return this.ids_map[v];
      });
    }

    index() {
      return this.facets;
    }

    serialize() {
      const bitsData = Object.create(null);

      if (this.facets?.bits_data) {
        for (const field in this.facets.bits_data) {
          bitsData[field] = Object.create(null);
          for (const val in this.facets.bits_data[field]) {
            bitsData[field][val] = this.facets.bits_data[field][val].array();
          }
        }
      }

      return {
        bitsData,
        ids: this._ids,
        idsMap: this.ids_map,
      };
    }

    get_item(_id) {
      return this._items_map[_id];
    }

    search(input, data = {}) {
      const config = this.config;
      const temp_facet = {};

      temp_facet.not_ids = facets_ids(
        this.facets.bits_data,
        input.not_filters
      );

      const filters = input_to_facet_filters(input, config);
      let temp_data = matrix(this.facets, filters);

      if (input.filters_query) {
        const filtersQuery = parse_boolean_query(input.filters_query);
        temp_data = filters_matrix(temp_data, filtersQuery);
      }

      temp_facet.bits_data_temp = temp_data.bits_data_temp;
      const bitsDataTemp = temp_facet.bits_data_temp;

      if (data.query_ids) {
        for (const key in bitsDataTemp) {
          for (const key2 in bitsDataTemp[key]) {
            bitsDataTemp[key][key2] = data.query_ids.new_intersection(
              bitsDataTemp[key][key2]
            );
          }
        }
      }

      if (data.test) {
        temp_facet.data = {};
        for (const key in bitsDataTemp) {
          temp_facet.data[key] = {};
          for (const key2 in bitsDataTemp[key]) {
            temp_facet.data[key][key2] = bitsDataTemp[key][key2].array();
          }
        }
      }

      temp_facet.ids = input.filters_query
        ? filters_ids(bitsDataTemp)
        : facets_ids(bitsDataTemp, input.filters);

      return temp_facet;
    }

    _loadFromSnapshot(snapshot) {
      const facets = {
        data: Object.create(null),
        bits_data: Object.create(null),
        bits_data_temp: Object.create(null),
      };

      if (snapshot.bitsData) {
        for (const field in snapshot.bitsData) {
          facets.bits_data[field] = Object.create(null);
          for (const val in snapshot.bitsData[field]) {
            facets.bits_data[field][val] = new FastBitSet$1(
              snapshot.bitsData[field][val],
            );
          }
        }
      }

      return facets;
    }
  }

  function itemsjs(items, configuration) {
    configuration = configuration || Object.create(null);

    // upsert id to items
    // throw error in tests if id does not exists

    let fulltext;
    if (configuration.native_search_enabled !== false) {
      fulltext = new Fulltext(items, configuration);
    }

    // index facets
    let facets = new Facets(items, configuration);

    return {
      /**
       * per_page
       * page
       * query
       * sort
       * filters
       */
      search: function (input) {
        input = input || Object.create(null);

        // allow runtime facet options via input.facets (alias for aggregations/filters)
        let effectiveConfiguration = configuration;
        if (input.facets) {
          const { aggregations, filters } = normalizeRuntimeFacetConfig(
            input.facets,
            configuration,
          );

          effectiveConfiguration = {
            ...configuration,
            aggregations,
          };

          // merge filters so buckets can mark selected values
          if (filters) {
            input.filters = {
              ...(input.filters || {}),
              ...filters,
            };
          }

          if (!input.filters_query) {
            const filters_query = buildFiltersQueryFromFacets(
              input.facets,
              effectiveConfiguration,
            );
            if (filters_query) {
              input.filters_query = filters_query;
            }
          }

          // Facets instance keeps reference to config; update for this run
          facets.config = effectiveConfiguration.aggregations;
        } else {
          facets.config = configuration.aggregations;
        }

        /**
         * merge configuration aggregation with user input
         */
        input.aggregations = mergeAggregations(
          effectiveConfiguration.aggregations,
          input,
        );

        const result = search(
          items,
          input,
          effectiveConfiguration,
          fulltext,
          facets,
        );

        if (result?.data?.aggregations && !result.data.facets) {
          result.data.facets = result.data.aggregations;
        }

        return result;
      },

      /**
       * returns list of similar elements to specified item id
       * id
       */
      similar: function (id, options) {
        return similar(items, id, options);
      },

      /**
       * returns list of elements for specific aggregation i.e. list of tags
       * name (aggregation name)
       * query
       * per_page
       * page
       */
      aggregation: function (input) {
        let aggregationConfiguration = configuration;

        if (input?.facets) {
          const { aggregations } = normalizeRuntimeFacetConfig(
            input.facets,
            configuration,
          );

          aggregationConfiguration = {
            ...configuration,
            aggregations,
          };

          facets.config = aggregationConfiguration.aggregations;
        } else {
          facets.config = configuration.aggregations;
        }

        return aggregation(
          items,
          input,
          aggregationConfiguration,
          fulltext,
          facets,
        );
      },

      /**
       * reindex items
       * reinitialize fulltext search
       */
      reindex: function (newItems) {
        items = newItems;
        fulltext = new Fulltext(items, configuration);
        facets = new Facets(items, configuration);
      },

      /**
       * export snapshots for faster cold starts
       */
      serializeFulltext: function () {
        if (!fulltext) {
          return null;
        }
        return fulltext.serialize();
      },

      serializeFacets: function () {
        return facets.serialize();
      },

      serializeAll: function () {
        return {
          version: 'itemsjs-snapshot-v1',
          fulltext: this.serializeFulltext(),
          facets: this.serializeFacets(),
        };
      },
    };
  }

  return itemsjs;

}));
