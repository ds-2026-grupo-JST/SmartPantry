using System;
using System.Security.Claims;
using System.Threading.Tasks;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Authorization;
using Volo.Abp.Domain.Entities;
using Volo.Abp.Modularity;
using Volo.Abp.Security.Claims;
using Volo.Abp.Validation;
using SmartPantry.Products;
using Xunit;

namespace SmartPantry.Pantries;

public abstract class PantryAppService_Tests<TStartupModule>
    : SmartPantryApplicationTestBase<TStartupModule>
    where TStartupModule : IAbpModule
{
    private readonly IPantryAppService _pantry;
    private readonly IProductAppService _products;
    private readonly ICurrentPrincipalAccessor _principal;

    protected PantryAppService_Tests()
    {
        _pantry = GetRequiredService<IPantryAppService>();
        _products = GetRequiredService<IProductAppService>();
        _principal = GetRequiredService<ICurrentPrincipalAccessor>();
    }

    private IDisposable LoginAs(Guid userId)
    {
        var identity = new ClaimsIdentity(new[]
        {
            new Claim(AbpClaimTypes.UserId, userId.ToString()),
            new Claim(AbpClaimTypes.UserName, "test-user")
        }, "Test");

        return _principal.Change(new ClaimsPrincipal(identity));
    }

    private async Task<Guid> CreateProductAsync(
        string barcode = "7790000000010")
    {
        var product = await _products.CreateAsync(new CreateProductDto
        {
            Barcode = barcode,
            Name = "Producto de prueba"
        });

        return product.Id;
    }

    private async Task<PantryItemDto> CreateItemAsync()
    {
        var productId = await CreateProductAsync();

        return await _pantry.CreateAsync(new CreatePantryItemDto
        {
            ProductId = productId
        });
    }

    [Fact]
    public async Task Should_Create_And_Get_Item_With_Missing_Data()
    {
        using var login = LoginAs(Guid.NewGuid());

        var created = await CreateItemAsync();
        var found = await _pantry.GetAsync(created.Id);

        Assert.Equal(created.Id, found.Id);
        Assert.Equal("Producto de prueba", found.ProductName);
        Assert.Null(found.Quantity);
        Assert.Null(found.Unit);
        Assert.Null(found.ExpirationDate);
        Assert.Equal(ItemStatus.Available, found.Status);
    }

    [Fact]
    public async Task Should_List_Items_With_Pagination()
    {
        using var login = LoginAs(Guid.NewGuid());

        await CreateItemAsync();

        var productId = await CreateProductAsync("7790000000011");

        await _pantry.CreateAsync(new CreatePantryItemDto
        {
            ProductId = productId
        });

        var first = await _pantry.GetListAsync(
            new PagedResultRequestDto
            {
                SkipCount = 0,
                MaxResultCount = 1
            });

        var second = await _pantry.GetListAsync(
            new PagedResultRequestDto
            {
                SkipCount = 1,
                MaxResultCount = 1
            });

        Assert.Equal(2L, first.TotalCount);
        Assert.Single(first.Items);
        Assert.Single(second.Items);
        Assert.NotEqual(first.Items[0].Id, second.Items[0].Id);
    }

    [Fact]
    public async Task Should_Update_Item()
    {
        using var login = LoginAs(Guid.NewGuid());

        var item = await CreateItemAsync();

        await _pantry.UpdateAsync(item.Id, new UpdatePantryItemDto
        {
            Quantity = 2.5m,
            Unit = "kg",
            ExpirationDate = new DateOnly(2027, 1, 10)
        });

        var found = await _pantry.GetAsync(item.Id);

        Assert.Equal(2.5m, found.Quantity);
        Assert.Equal("kg", found.Unit);
        Assert.Equal(new DateOnly(2027, 1, 10),
            found.ExpirationDate);
    }

    [Fact]
    public async Task Should_Mark_Item_As_Consumed()
    {
        using var login = LoginAs(Guid.NewGuid());

        var item = await CreateItemAsync();

        await _pantry.MarkAsConsumedAsync(item.Id);

        var found = await _pantry.GetAsync(item.Id);

        Assert.Equal(ItemStatus.Consumed, found.Status);
    }

    [Fact]
    public async Task Should_Delete_Own_Item()
    {
        using var login = LoginAs(Guid.NewGuid());

        var item = await CreateItemAsync();

        await _pantry.DeleteAsync(item.Id);

        await Assert.ThrowsAnyAsync<EntityNotFoundException>(
            () => _pantry.GetAsync(item.Id));

        var list = await _pantry.GetListAsync(
            new PagedResultRequestDto());

        Assert.Empty(list.Items);
        Assert.Equal(0L, list.TotalCount);
    }

    [Fact]
    public async Task Should_Isolate_Items_Between_Users()
    {
        var ownerId = Guid.NewGuid();
        var otherId = Guid.NewGuid();
        Guid itemId;

        using (LoginAs(ownerId))
        {
            var item = await CreateItemAsync();
            itemId = item.Id;
        }

        using (LoginAs(otherId))
        {
            var list = await _pantry.GetListAsync(
                new PagedResultRequestDto());

            Assert.Empty(list.Items);
            Assert.Equal(0L, list.TotalCount);

            await Assert.ThrowsAnyAsync<EntityNotFoundException>(
                () => _pantry.GetAsync(itemId));

            await Assert.ThrowsAnyAsync<EntityNotFoundException>(
                () => _pantry.UpdateAsync(itemId,
                    new UpdatePantryItemDto { Quantity = 99 }));

            await Assert.ThrowsAnyAsync<EntityNotFoundException>(
                () => _pantry.MarkAsConsumedAsync(itemId));

            await Assert.ThrowsAnyAsync<EntityNotFoundException>(
                () => _pantry.DeleteAsync(itemId));
        }

        using (LoginAs(ownerId))
        {
            var found = await _pantry.GetAsync(itemId);

            Assert.Equal(ItemStatus.Available, found.Status);
            Assert.Null(found.Quantity);
        }
    }

    [Fact]
    public async Task Should_Reject_Unauthenticated_User()
    {
        using var anonymous = _principal.Change(
            new ClaimsPrincipal(new ClaimsIdentity()));

        await Assert.ThrowsAnyAsync<AbpAuthorizationException>(
            () => _pantry.GetListAsync(
                new PagedResultRequestDto()));
    }

    [Fact]
    public async Task Should_Reject_Invalid_Quantity_And_Unit()
    {
        using var login = LoginAs(Guid.NewGuid());

        var item = await CreateItemAsync();

        await Assert.ThrowsAnyAsync<AbpValidationException>(
            () => _pantry.UpdateAsync(item.Id,
                new UpdatePantryItemDto { Quantity = -1 }));

        await Assert.ThrowsAnyAsync<AbpValidationException>(
            () => _pantry.UpdateAsync(item.Id,
                new UpdatePantryItemDto
                {
                    Unit = new string('a', 33)
                }));
    }
}
