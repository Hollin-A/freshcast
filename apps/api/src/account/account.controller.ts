import { Controller, Delete, HttpCode } from "@nestjs/common";
import { ApiNoContentResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser, type SessionUser } from "../auth/current-session.decorator.js";
import { ApiProblemResponse } from "../openapi/problem.dto.js";
import { AccountService } from "./account.service.js";

@ApiTags("account")
@Controller("me")
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Delete()
  @HttpCode(204)
  @ApiOperation({
    summary: "Permanently delete the signed-in Vendor's account, their Business and all its data. The session stops working.",
  })
  @ApiNoContentResponse({ description: "The account is deleted" })
  @ApiProblemResponse(422, "The Demo account can't be deleted (DEMO_ACCOUNT_PROTECTED)")
  delete(@CurrentUser() user: SessionUser): Promise<void> {
    return this.account.delete(user.id);
  }
}
