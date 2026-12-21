BEGIN TRANSACTION;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019021450_AddPassTokenTable'
)
BEGIN
    CREATE TABLE [PassToken] (
        [Id] uniqueidentifier NOT NULL,
        [CreatedOn] datetimeoffset NOT NULL,
        [CreatedBy] nvarchar(250) NULL,
        [Jti] nvarchar(64) NOT NULL,
        [VisitorRegistrationId] uniqueidentifier NOT NULL,
        [EventId] uniqueidentifier NOT NULL,
        [ExpiresAt] datetimeoffset NOT NULL,
        [Revoked] bit NOT NULL,
        [RevokedAt] datetimeoffset NULL,
        [RevokedReason] nvarchar(256) NULL,
        CONSTRAINT [PK_PassToken] PRIMARY KEY ([Id])
    );
END;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019021450_AddPassTokenTable'
)
BEGIN
    CREATE UNIQUE INDEX [IX_PassToken_Jti] ON [PassToken] ([Jti]);
END;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019021450_AddPassTokenTable'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261019021450_AddPassTokenTable', N'8.0.0');
END;
GO

COMMIT;
GO

BEGIN TRANSACTION;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019034749_AddRegistrationStatusAndPassTokenToVisitorRegistration'
)
BEGIN
    ALTER TABLE [VisitorRegistration] ADD [PassToken] nvarchar(2048) NULL;
END;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019034749_AddRegistrationStatusAndPassTokenToVisitorRegistration'
)
BEGIN
    ALTER TABLE [VisitorRegistration] ADD [Status] nvarchar(64) NOT NULL DEFAULT N'Confirmed';
END;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019034749_AddRegistrationStatusAndPassTokenToVisitorRegistration'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261019034749_AddRegistrationStatusAndPassTokenToVisitorRegistration', N'8.0.0');
END;
GO

COMMIT;
GO

BEGIN TRANSACTION;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019100438_AddKioskDeviceTable'
)
BEGIN
    CREATE TABLE [KioskDevice] (
        [Id] uniqueidentifier NOT NULL,
        [CreatedOn] datetimeoffset NOT NULL,
        [CreatedBy] nvarchar(250) NULL,
        [UpdatedOn] datetimeoffset NULL,
        [UpdatedBy] nvarchar(250) NULL,
        [Name] nvarchar(250) NOT NULL,
        [HashedDeviceToken] nvarchar(64) NULL,
        [RegistrationCounterId] uniqueidentifier NOT NULL,
        [Status] nvarchar(64) NOT NULL,
        [LastSeenAt] datetimeoffset NULL,
        [ProvisioningCodeHash] nvarchar(64) NULL,
        [ProvisioningCodeExpiresAt] datetimeoffset NULL,
        [Provisioned] bit NOT NULL,
        CONSTRAINT [PK_KioskDevice] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_KioskDevice_VisitorRegistrationCounter_RegistrationCounterId] FOREIGN KEY ([RegistrationCounterId]) REFERENCES [VisitorRegistrationCounter] ([Id]) ON DELETE NO ACTION
    );
END;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019100438_AddKioskDeviceTable'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_KioskDevice_HashedDeviceToken] ON [KioskDevice] ([HashedDeviceToken]) WHERE [HashedDeviceToken] IS NOT NULL');
END;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019100438_AddKioskDeviceTable'
)
BEGIN
    EXEC(N'CREATE INDEX [IX_KioskDevice_ProvisioningCodeHash] ON [KioskDevice] ([ProvisioningCodeHash]) WHERE [ProvisioningCodeHash] IS NOT NULL');
END;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019100438_AddKioskDeviceTable'
)
BEGIN
    CREATE INDEX [IX_KioskDevice_RegistrationCounterId] ON [KioskDevice] ([RegistrationCounterId]);
END;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019100438_AddKioskDeviceTable'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261019100438_AddKioskDeviceTable', N'8.0.0');
END;
GO

COMMIT;
GO

BEGIN TRANSACTION;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019101959_AddGateEventTable'
)
BEGIN
    CREATE TABLE [GateEvent] (
        [Id] uniqueidentifier NOT NULL,
        [CreatedOn] datetimeoffset NOT NULL,
        [CreatedBy] nvarchar(250) NULL,
        [VisitorRegistrationId] uniqueidentifier NOT NULL,
        [EventId] uniqueidentifier NOT NULL,
        [ScheduleDate] datetimeoffset NOT NULL,
        [Direction] nvarchar(64) NOT NULL,
        [GateName] nvarchar(250) NOT NULL,
        [OperatorUserId] uniqueidentifier NOT NULL,
        [Timestamp] datetimeoffset NOT NULL,
        [Result] nvarchar(64) NOT NULL,
        [VisitorName] nvarchar(512) NULL,
        [PassCategory] nvarchar(250) NULL,
        CONSTRAINT [PK_GateEvent] PRIMARY KEY ([Id])
    );
END;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019101959_AddGateEventTable'
)
BEGIN
    CREATE INDEX [IX_GateEvent_EventId_Timestamp] ON [GateEvent] ([EventId], [Timestamp]);
END;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019101959_AddGateEventTable'
)
BEGIN
    CREATE INDEX [IX_GateEvent_EventId_VisitorRegistrationId_ScheduleDate] ON [GateEvent] ([EventId], [VisitorRegistrationId], [ScheduleDate]);
END;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261019101959_AddGateEventTable'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261019101959_AddGateEventTable', N'8.0.0');
END;
GO

COMMIT;
GO

BEGIN TRANSACTION;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261121015352_AddOtpFailedAttempts'
)
BEGIN
    ALTER TABLE [OTPQueue] ADD [FailedAttempts] int NOT NULL DEFAULT 0;
END;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261121015352_AddOtpFailedAttempts'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261121015352_AddOtpFailedAttempts', N'8.0.0');
END;
GO

COMMIT;
GO

BEGIN TRANSACTION;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261125100908_AddMultiDayMaximumTotal'
)
BEGIN
    ALTER TABLE [PassCategorySettings] ADD [MultiDayMaximumTotal] decimal(18,2) NULL;
END;
GO

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261125100908_AddMultiDayMaximumTotal'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261125100908_AddMultiDayMaximumTotal', N'8.0.0');
END;
GO

COMMIT;
GO

