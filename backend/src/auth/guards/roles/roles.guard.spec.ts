import { describe, expect, it } from '@jest/globals';
import {
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { RolesGuard } from './roles.guard.js';
import { Roles } from '../../decorators/role-decorators.js';
import { Role } from '../../../users/entities/user.entity.js';

// Controller giả để kiểm tra metadata thật.
@Roles(Role.STAFF, Role.ADMIN)
class RestrictedController {
  staffAction() {}

  @Roles(Role.CUSTOMER)
  customerAction() {}
}

class PublicController {
  publicAction() {}
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  function createContext(
    controller: new () => object,
    handler: () => void,
    role?: Role,
  ): ExecutionContext {
    const request = {
      user:
        role === undefined
          ? undefined
          : {
              sub: 'user-1',
              role,
            },
    };

    return {
      getClass: () => controller,
      getHandler: () => handler,
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
  }

  it('không khai báo Roles thì cho qua bước kiểm tra quyền', () => {
    const context = createContext(
      PublicController,
      PublicController.prototype.publicAction,
    );

    expect(guard.canActivate(context)).toBe(true);
  });

  it('API yêu cầu quyền nhưng không có user thì trả 401', () => {
    const context = createContext(
      RestrictedController,
      RestrictedController.prototype.staffAction,
    );

    expect(() => guard.canActivate(context)).toThrow(
      UnauthorizedException,
    );
  });

  it('CUSTOMER không được gọi API dành cho STAFF hoặc ADMIN', () => {
    const context = createContext(
      RestrictedController,
      RestrictedController.prototype.staffAction,
      Role.CUSTOMER,
    );

    expect(() => guard.canActivate(context)).toThrow(
      ForbiddenException,
    );
  });

  it.each([Role.STAFF, Role.ADMIN])(
    '%s được gọi API theo quyền khai báo ở class',
    (role) => {
      const context = createContext(
        RestrictedController,
        RestrictedController.prototype.staffAction,
        role,
      );

      expect(guard.canActivate(context)).toBe(true);
    },
  );

  it('Roles ở method được ưu tiên: CUSTOMER được phép', () => {
    const context = createContext(
      RestrictedController,
      RestrictedController.prototype.customerAction,
      Role.CUSTOMER,
    );

    expect(guard.canActivate(context)).toBe(true);
  });

  it('Roles ở method thay thế quyền class: STAFF bị từ chối', () => {
    const context = createContext(
      RestrictedController,
      RestrictedController.prototype.customerAction,
      Role.STAFF,
    );

    expect(() => guard.canActivate(context)).toThrow(
      ForbiddenException,
    );
  });
});