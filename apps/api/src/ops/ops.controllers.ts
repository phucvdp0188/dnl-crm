import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { ConfirmBody, ReconcileBody, ReturnBody } from '../bang-viec/duyet-viec.service.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import { CommentCreateBody, CommentsService } from './comments.service.js';
import {
  ProjectCreateBody,
  ProjectPatchBody,
  ProjectQuery,
  ProjectsService,
  ProjectStatusBody,
} from './projects.service.js';
import {
  CheckBody,
  TaskCreateBody,
  TaskPatchBody,
  TaskQuery,
  TasksService,
  TaskStatusBody,
  TaskTransferBody,
} from './tasks.service.js';

@Controller('projects')
@RequirePermission('DA_XEM')
export class ProjectsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.projects.list(actor, parseBody(ProjectQuery, query));
  }

  @Get(':id')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.projects.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Post()
  @RequirePermission('DA_XEM', 'DA_TAO')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ProjectCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.projects.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch(':id')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.projects.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(ProjectPatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Post(':id([^:/]+)::move-status')
  async moveStatus(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const projectId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(ProjectStatusBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) =>
        this.projects.moveStatus(tx, actor, projectId, version, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Post(':id([^:/]+)::generate-tasks')
  async generateTasks(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const projectId = parseId(id);
    const version = requireIfMatch(req);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.projects.generateTasks(tx, actor, projectId, version, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }
}

@Controller('tasks')
export class TasksController {
  constructor(
    private readonly tasks: TasksService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.tasks.list(actor, parseBody(TaskQuery, query));
  }

  @Get(':id')
  @RequirePermission('KH_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.tasks.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Post()
  @RequirePermission('CV_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(TaskCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.tasks.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch(':id')
  @RequirePermission('CV_SUA')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.tasks.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(TaskPatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Post(':id([^:/]+)::move-status')
  @RequirePermission('CV_SUA')
  async moveStatus(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const taskId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(TaskStatusBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.tasks.moveStatus(tx, actor, taskId, version, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Post(':id/checklist/:itemId([^:/]+)::check')
  @RequirePermission('CV_SUA')
  async check(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const taskId = parseId(id);
    const muc = parseId(itemId);
    const input = parseBody(CheckBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.tasks.check(tx, actor, taskId, muc, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }
  @Get(':id/review')
  @RequirePermission('KH_XEM')
  review(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    return this.tasks.review(actor, parseId(id));
  }

  @Post(':id([^:/]+)::submit')
  @RequirePermission('CV_SUA')
  async submit(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const taskId = parseId(id);
    const version = requireIfMatch(req);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.tasks.submit(tx, actor, taskId, version, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Post(':id([^:/]+)::confirm')
  @RequirePermission('BV_DUYET')
  async confirm(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const taskId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(ConfirmBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.tasks.confirm(tx, actor, taskId, version, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Post(':id([^:/]+)::return')
  @RequirePermission('BV_DUYET')
  async returnTask(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const taskId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(ReturnBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.tasks.returnTask(tx, actor, taskId, version, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Post(':id([^:/]+)::reconcile')
  @RequirePermission('CV_SUA')
  async reconcile(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const taskId = parseId(id);
    const input = parseBody(ReconcileBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.tasks.reconcile(tx, actor, taskId, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }
}

/** `POST /v1/tasks:transfer` (`Api.js` `transferTasks`). */
@Controller()
export class TaskTransferController {
  constructor(
    private readonly tasks: TasksService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Post('tasks::transfer')
  @RequirePermission('CV_GIAO')
  transfer(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(TaskTransferBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.tasks.transfer(tx, actor, input, requestContext(req)),
    });
  }
}

/** Trao đổi nội bộ trên công việc (`KH_XEM`) và dự án (`DA_XEM`), phạm vi kiểm theo bản ghi. */
@Controller()
export class CommentsController {
  constructor(
    private readonly comments: CommentsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('tasks/:id/comments')
  @RequirePermission('KH_XEM')
  listTask(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    return this.comments.list(actor, 'cong_viec', parseId(id));
  }

  @Post('tasks/:id/comments')
  @RequirePermission('KH_XEM')
  createTask(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.tao(actor, 'cong_viec', parseId(id), body, req, reply);
  }

  @Get('projects/:id/comments')
  @RequirePermission('DA_XEM')
  listProject(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    return this.comments.list(actor, 'du_an', parseId(id));
  }

  @Post('projects/:id/comments')
  @RequirePermission('DA_XEM')
  createProject(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.tao(actor, 'du_an', parseId(id), body, req, reply);
  }

  private tao(
    actor: UserActor,
    loai: 'cong_viec' | 'du_an',
    id: string,
    body: unknown,
    req: FastifyRequest,
    reply: FastifyReply,
  ) {
    const input = parseBody(CommentCreateBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.comments.create(tx, actor, loai, id, input, requestContext(req)),
    });
  }
}
